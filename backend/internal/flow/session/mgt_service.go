// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package session

import (
	"context"
	"net/url"
	"strings"
	"time"

	"github.com/thunder-id/thunderid/internal/entity"
	"github.com/thunder-id/thunderid/internal/entitytype"
	oauth2const "github.com/thunder-id/thunderid/internal/oauth/oauth2/constants"
	"github.com/thunder-id/thunderid/internal/system/log"
	"github.com/thunder-id/thunderid/internal/system/security"
	sysutils "github.com/thunder-id/thunderid/internal/system/utils"
	tidcommon "github.com/thunder-id/thunderid/pkg/thunderidengine/common"
)

// sessionMgtServiceInterface lists live SSO sessions for the session management API.
type sessionMgtServiceInterface interface {
	// ListSessions returns one page of the live sessions of a user (userID) or of an application (appID).
	// Exactly one of them must be given.
	ListSessions(ctx context.Context, userID, appID string, limit, offset int) (
		*sessionListResponse, *tidcommon.ServiceError)
	// ListOwnSessions returns one page of the authenticated caller's own live sessions, with the one behind
	// the caller's access token marked as current.
	ListOwnSessions(ctx context.Context, limit, offset int) (*sessionListResponse, *tidcommon.ServiceError)
}

// sessionMgtService lists sessions and resolves the user and application details shown with them.
type sessionMgtService struct {
	sessions    sessionLister
	entities    entity.EntityServiceInterface
	entityTypes entitytype.EntityTypeServiceInterface
	apps        applicationProvider
	logger      *log.Logger
}

// newSessionMgtService creates the session management service.
func newSessionMgtService(sessions sessionLister, entities entity.EntityServiceInterface,
	entityTypes entitytype.EntityTypeServiceInterface, apps applicationProvider) sessionMgtServiceInterface {
	return &sessionMgtService{
		sessions:    sessions,
		entities:    entities,
		entityTypes: entityTypes,
		apps:        apps,
		logger:      log.GetLogger().With(log.String(log.LoggerKeyComponentName, "SessionMgtService")),
	}
}

// ListSessions implements sessionMgtServiceInterface.
func (s *sessionMgtService) ListSessions(ctx context.Context, userID, appID string, limit, offset int) (
	*sessionListResponse, *tidcommon.ServiceError) {
	userID = strings.TrimSpace(userID)
	appID = strings.TrimSpace(appID)
	if (userID == "") == (appID == "") {
		return nil, &ErrorInvalidListFilter
	}
	// The system permission reaches every organization unit, so its holder sees every session. Any other
	// caller sees only the sessions with an application signed in under the unit its token names, and only
	// those applications. The security middleware refuses such a caller when its token names no unit.
	var ouID *string
	if !security.HasSystemPermission(security.GetPermissions(ctx)) {
		tokenOUID := security.GetOUID(ctx)
		if tokenOUID == "" {
			return nil, &tidcommon.ErrorUnauthorized
		}
		ouID = &tokenOUID
	}

	var (
		page       *sessionPage
		err        error
		extraQuery string
	)
	now := time.Now().UTC()
	if userID != "" {
		page, err = s.sessions.listLiveBySubject(ctx, userID, ouID, now, limit, offset)
		extraQuery = "&userId=" + url.QueryEscape(userID)
	} else {
		page, err = s.sessions.listLiveByApp(ctx, appID, ouID, now, limit, offset)
		extraQuery = "&appId=" + url.QueryEscape(appID)
	}
	if err != nil {
		s.logger.Error(ctx, "Failed to list sessions", log.Error(err))
		return nil, &tidcommon.InternalServerError
	}

	displays := s.subjectDisplays(ctx, page.Sessions)
	// A session permission doesn't let the caller read applications, so they are read as the runtime.
	apps := s.appDisplays(security.WithRuntimeContext(ctx), page.Sessions)
	sessions := make([]sessionResponse, 0, len(page.Sessions))
	for _, sess := range page.Sessions {
		sessions = append(sessions, toSessionResponse(sess, displays, apps))
	}
	return buildListResponse(sessions, page.TotalResults, "/sessions", limit, offset, extraQuery), nil
}

// ListOwnSessions implements sessionMgtServiceInterface.
func (s *sessionMgtService) ListOwnSessions(ctx context.Context, limit, offset int) (
	*sessionListResponse, *tidcommon.ServiceError) {
	subject := security.GetSubject(ctx)

	// The caller sees only the sessions with an application signed in under the organization unit its own
	// sign-in was recorded under, and only those applications, so an application in one unit can't see the
	// user's sign-ins in another. The unit is read from the participant that holds the token's family, not
	// from the token's claims, which the application's token configuration decides. A token that no
	// participant holds sees no session.
	tokenFamilyID, _ := security.GetAttribute(ctx, oauth2const.ClaimTokenFamilyID).(string)
	if tokenFamilyID == "" {
		return buildListResponse([]sessionResponse{}, 0, "/users/me/sessions", limit, offset, ""), nil
	}
	participant, err := s.sessions.getSubjectParticipantByTokenFamily(ctx, subject, tokenFamilyID)
	if err != nil {
		s.logger.Error(ctx, "Failed to read the caller's session participant", log.Error(err))
		return nil, &tidcommon.InternalServerError
	}
	if participant == nil {
		return buildListResponse([]sessionResponse{}, 0, "/users/me/sessions", limit, offset, ""), nil
	}

	page, err := s.sessions.listLiveBySubject(ctx, subject, &participant.OUID, time.Now().UTC(), limit, offset)
	if err != nil {
		s.logger.Error(ctx, "Failed to list own sessions", log.Error(err))
		return nil, &tidcommon.InternalServerError
	}

	// The caller already knows who they are, so only the applications are resolved. The caller signed in to
	// these applications but may not be allowed to read them, so they are read as the runtime.
	apps := s.appDisplays(security.WithRuntimeContext(ctx), page.Sessions)
	sessions := make([]sessionResponse, 0, len(page.Sessions))
	for _, sess := range page.Sessions {
		resp := toSessionResponse(sess, nil, apps)
		isCurrent := isCurrentSession(sess, tokenFamilyID)
		resp.IsCurrent = &isCurrent
		sessions = append(sessions, resp)
	}
	return buildListResponse(sessions, page.TotalResults, "/users/me/sessions", limit, offset, ""), nil
}

// subjectDisplays resolves the display name of each distinct user or agent across the sessions in one read.
// A subject that can't be found, or a failed read, leaves the name out.
func (s *sessionMgtService) subjectDisplays(ctx context.Context, sessions []sessionDetail) map[string]string {
	seen := make(map[string]bool, len(sessions))
	subjectIDs := make([]string, 0, len(sessions))
	for _, sess := range sessions {
		if !seen[sess.SubjectID] {
			seen[sess.SubjectID] = true
			subjectIDs = append(subjectIDs, sess.SubjectID)
		}
	}
	if len(subjectIDs) == 0 {
		return nil
	}
	subjects, err := s.entities.GetEntitiesByIDs(ctx, subjectIDs)
	if err != nil {
		s.logger.Warn(ctx, "Failed to read the session subjects for their display names", log.Error(err))
		return nil
	}
	return entitytype.ResolveEntityDisplays(ctx, subjects, s.entityTypes, s.logger)
}

// appDisplays resolves the name and logo of each distinct participating application across the sessions,
// once per application. An application that can't be found gets neither.
func (s *sessionMgtService) appDisplays(ctx context.Context, sessions []sessionDetail) map[string]appDisplay {
	apps := make(map[string]appDisplay)
	for _, sess := range sessions {
		for _, p := range sess.Participants {
			if _, seen := apps[p.AppID]; seen {
				continue
			}
			apps[p.AppID] = appDisplay{}
			if a, svcErr := s.apps.GetApplication(ctx, p.AppID); svcErr == nil && a != nil {
				apps[p.AppID] = appDisplay{name: a.Name, logoURL: a.LogoURL}
			}
		}
	}
	return apps
}

// isCurrentSession reports whether the session issued the caller's access token: one of its participants
// holds the token's family.
func isCurrentSession(sess sessionDetail, tokenFamilyID string) bool {
	for _, p := range sess.Participants {
		if p.TokenFamilyID == tokenFamilyID {
			return true
		}
	}
	return false
}

// buildListResponse assembles the paginated list body. basePath is the route the pagination links point
// back to, and extraQuery carries the list filter into them.
func buildListResponse(sessions []sessionResponse, total int, basePath string, limit, offset int,
	extraQuery string) *sessionListResponse {
	return &sessionListResponse{
		TotalResults: total,
		StartIndex:   offset + 1,
		Count:        len(sessions),
		Sessions:     sessions,
		Links:        sysutils.BuildPaginationLinks(basePath, limit, offset, total, extraQuery),
	}
}
