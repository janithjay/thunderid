// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package session

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/suite"

	"github.com/thunder-id/thunderid/internal/entitytype"
	"github.com/thunder-id/thunderid/internal/system/security"
	sysutils "github.com/thunder-id/thunderid/internal/system/utils"
	tidcommon "github.com/thunder-id/thunderid/pkg/thunderidengine/common"
	"github.com/thunder-id/thunderid/pkg/thunderidengine/providers"
	"github.com/thunder-id/thunderid/tests/mocks/entitymock"
	"github.com/thunder-id/thunderid/tests/mocks/entitytypemock"
)

type MgtServiceTestSuite struct {
	suite.Suite
	sessions    *sessionListerMock
	entities    *entitymock.EntityServiceInterfaceMock
	entityTypes *entitytypemock.EntityTypeServiceInterfaceMock
	apps        *applicationProviderMock
	svc         sessionMgtServiceInterface
}

func TestMgtServiceTestSuite(t *testing.T) {
	suite.Run(t, new(MgtServiceTestSuite))
}

func (s *MgtServiceTestSuite) SetupSuite() {
	security.InitDataPlanePermissions("")
}

func (s *MgtServiceTestSuite) SetupTest() {
	s.sessions = newSessionListerMock(s.T())
	s.entities = entitymock.NewEntityServiceInterfaceMock(s.T())
	s.entityTypes = entitytypemock.NewEntityTypeServiceInterfaceMock(s.T())
	s.apps = newApplicationProviderMock(s.T())
	s.svc = newSessionMgtService(s.sessions, s.entities, s.entityTypes, s.apps)
}

func sampleDetail(id string, participants ...Participant) sessionDetail {
	base := time.Date(2026, 6, 16, 10, 0, 0, 0, time.UTC)
	return sessionDetail{
		Session: Session{
			SessionID:         id,
			SubjectID:         "user-1",
			FlowID:            "flow-1",
			HandleID:          "handle-secret",
			AuthenticatedAt:   base,
			CreatedAt:         base,
			LastActiveAt:      base.Add(time.Minute),
			IdleExpiresAt:     base.Add(31 * time.Minute),
			AbsoluteExpiresAt: base.Add(8 * time.Hour),
			Properties: SessionProperties{
				UserAgent:    "Mozilla/5.0",
				CreationIP:   "198.51.100.7",
				LastActiveIP: "203.0.113.10",
			},
			State: StateActive,
		},
		Participants: participants,
	}
}

func onePage(details ...sessionDetail) *sessionPage {
	return &sessionPage{Sessions: details, TotalResults: len(details)}
}

// adminContext is an administrator holding the given permissions, under ouID when not empty.
func adminContext(ouID string, permissions ...string) context.Context {
	return security.WithSecurityContextTest(context.Background(),
		security.NewSecurityContextForTest("admin-1", ouID, "", permissions, nil))
}

// selfContext is the user user-1 whose token holds the token family tfid, when not empty.
func selfContext(tfid string) context.Context {
	attributes := map[string]interface{}{}
	if tfid != "" {
		attributes["tfid"] = tfid
	}
	return security.WithSecurityContextTest(context.Background(),
		security.NewSecurityContextForTest("user-1", "", "", nil, attributes))
}

func (s *MgtServiceTestSuite) expectUserDisplay(display string) {
	s.entities.EXPECT().GetEntitiesByIDs(mock.Anything, []string{"user-1"}).Return([]providers.Entity{{
		ID: "user-1", Category: providers.EntityCategoryUser, Type: "employee",
		Attributes: json.RawMessage(`{"name":"` + display + `"}`),
	}}, nil).Once()
	s.entityTypes.EXPECT().GetDisplayAttributesByHandles(mock.Anything, entitytype.TypeCategoryUser,
		[]string{"employee"}).Return(map[string]string{"employee": "name"}, nil).Once()
}

func (s *MgtServiceTestSuite) expectApp(appID, name string) {
	s.apps.EXPECT().GetApplication(mock.MatchedBy(security.IsRuntimeContext), appID).
		Return(&providers.Application{Name: name}, nil).Once()
}

func (s *MgtServiceTestSuite) TestListSessions_ByUser() {
	detail := sampleDetail("sess-1",
		Participant{SessionID: "sess-1", AppID: "app-a", TokenFamilyID: "tfid-secret"},
		Participant{SessionID: "sess-1", AppID: "app-b"})
	s.sessions.EXPECT().listLiveBySubject(mock.Anything, "user-1", noOU, mock.AnythingOfType("time.Time"), 30, 0).
		Return(onePage(detail), nil)
	s.expectUserDisplay("Alice")
	// The caller may hold only the session permission, so applications are read as the runtime.
	s.apps.EXPECT().GetApplication(mock.MatchedBy(security.IsRuntimeContext), "app-a").
		Return(&providers.Application{Name: "App A", LogoURL: "https://example.com/app-a.png"}, nil).Once()
	s.apps.EXPECT().GetApplication(mock.MatchedBy(security.IsRuntimeContext), "app-b").
		Return(nil, &tidcommon.InternalServerError).Once()

	resp, svcErr := s.svc.ListSessions(adminContext("", "system"), " user-1 ", "", 30, 0)

	s.Require().Nil(svcErr)
	s.Equal(1, resp.TotalResults)
	s.Equal(1, resp.StartIndex)
	s.Equal(1, resp.Count)
	s.Require().Len(resp.Sessions, 1)
	got := resp.Sessions[0]
	s.Equal("sess-1", got.ID)
	s.Equal("user-1", got.UserID)
	s.Equal("Alice", got.UserDisplayName)
	s.Equal("Mozilla/5.0", got.UserAgent)
	s.Equal("198.51.100.7", got.CreationIP)
	s.Equal("203.0.113.10", got.LastActiveIP)
	s.Equal("2026-06-16T10:01:00Z", got.LastActiveAt)
	s.Equal("2026-06-16T18:00:00Z", got.AbsoluteExpiresAt)
	s.Nil(got.IsCurrent, "admin listings don't mark a current session")
	s.Equal([]participantResponse{
		{AppID: "app-a", AppName: "App A", AppLogoURL: "https://example.com/app-a.png"},
		{AppID: "app-b"},
	}, got.Participants)
}

func (s *MgtServiceTestSuite) TestListSessions_ByAppResolvesEachNameOnce() {
	page := &sessionPage{
		Sessions: []sessionDetail{
			sampleDetail("sess-1", Participant{AppID: "app-a"}),
			sampleDetail("sess-2", Participant{AppID: "app-a"}),
		},
		TotalResults: 45,
	}
	s.sessions.EXPECT().listLiveByApp(mock.Anything, "app-a", noOU, mock.AnythingOfType("time.Time"), 20, 20).
		Return(page, nil)
	s.entities.EXPECT().GetEntitiesByIDs(mock.Anything, []string{"user-1"}).Return(nil, errors.New("db down")).Once()
	s.expectApp("app-a", "App A")

	resp, svcErr := s.svc.ListSessions(adminContext("", "system"), "", "app-a", 20, 20)

	s.Require().Nil(svcErr)
	s.Equal(45, resp.TotalResults)
	s.Equal(21, resp.StartIndex)
	s.Equal(2, resp.Count)
	s.Contains(resp.Links, sysutils.Link{Href: "/sessions?offset=40&limit=20&appId=app-a", Rel: "next"})
	s.Empty(resp.Sessions[0].UserDisplayName, "a failed read leaves the name out")
}

// An administrator holding only the org permission sees the sessions and applications of the organization
// unit its token names, each application with the unit it signed in under.
func (s *MgtServiceTestSuite) TestListSessions_OrgAdminSeesItsOwnOU() {
	detail := sampleDetail("sess-1", Participant{SessionID: "sess-1", AppID: "app-a", OUID: "ou-1"})
	s.sessions.EXPECT().listLiveBySubject(mock.Anything, "user-1", new("ou-1"), mock.AnythingOfType("time.Time"),
		30, 0).Return(onePage(detail), nil)
	s.entities.EXPECT().GetEntitiesByIDs(mock.Anything, []string{"user-1"}).Return([]providers.Entity{}, nil).Once()
	s.expectApp("app-a", "App A")

	resp, svcErr := s.svc.ListSessions(adminContext("ou-1", "org:session:view"), "user-1", "", 30, 0)

	s.Require().Nil(svcErr)
	s.Require().Len(resp.Sessions, 1)
	s.Empty(resp.Sessions[0].UserDisplayName, "a subject that can't be found gets no name")
	s.Equal([]participantResponse{{AppID: "app-a", OUID: "ou-1", AppName: "App A"}}, resp.Sessions[0].Participants)
}

// The system permission reaches every organization unit, whichever unit the token names.
func (s *MgtServiceTestSuite) TestListSessions_SystemPermissionSeesEveryOU() {
	s.sessions.EXPECT().listLiveByApp(mock.Anything, "app-a", noOU, mock.AnythingOfType("time.Time"), 30, 0).
		Return(onePage(), nil)

	resp, svcErr := s.svc.ListSessions(adminContext("ou-1", "system"), "", "app-a", 30, 0)

	s.Require().Nil(svcErr)
	s.Empty(resp.Sessions)
}

// The middleware refuses an org permission without a unit; the service refuses it too rather than reading
// the sessions of every unit.
func (s *MgtServiceTestSuite) TestListSessions_OrgAdminWithoutAUnitIsRefused() {
	_, svcErr := s.svc.ListSessions(adminContext("", "org:session:view"), "user-1", "", 30, 0)

	s.Equal(&tidcommon.ErrorUnauthorized, svcErr)
}

func (s *MgtServiceTestSuite) TestListSessions_NeedsExactlyOneFilter() {
	for name, filter := range map[string][2]string{
		"no filter": {"", ""}, "blank filter": {" ", ""}, "both filters": {"u", "a"},
	} {
		s.Run(name, func() {
			_, svcErr := s.svc.ListSessions(adminContext("", "system"), filter[0], filter[1], 30, 0)
			s.Equal(&ErrorInvalidListFilter, svcErr)
		})
	}
}

func (s *MgtServiceTestSuite) TestListSessions_SessionError() {
	s.sessions.EXPECT().listLiveBySubject(mock.Anything, "user-1", noOU, mock.Anything, 30, 0).
		Return(nil, errors.New("db down"))

	_, svcErr := s.svc.ListSessions(adminContext("", "system"), "user-1", "", 30, 0)

	s.Equal(&tidcommon.InternalServerError, svcErr)
}

// The caller sees the sessions of the organization unit its own participant was recorded under, whatever its
// token's claims say, and the session that holds its token family is marked as current.
func (s *MgtServiceTestSuite) TestListOwnSessions_ScopedByTheTokensParticipant() {
	s.sessions.EXPECT().getSubjectParticipantByTokenFamily(mock.Anything, "user-1", "tfid-mine").
		Return(&Participant{SessionID: "sess-2", AppID: "app-a", OUID: "ou-1"}, nil)
	page := &sessionPage{
		Sessions: []sessionDetail{
			sampleDetail("sess-1", Participant{AppID: "app-a", OUID: "ou-1", TokenFamilyID: "tfid-other"}),
			sampleDetail("sess-2", Participant{AppID: "app-a", OUID: "ou-1", TokenFamilyID: "tfid-mine"}),
		},
		TotalResults: 2,
	}
	s.sessions.EXPECT().listLiveBySubject(mock.Anything, "user-1", new("ou-1"), mock.Anything, 30, 0).
		Return(page, nil)
	s.expectApp("app-a", "App A")

	resp, svcErr := s.svc.ListOwnSessions(selfContext("tfid-mine"), 30, 0)

	s.Require().Nil(svcErr)
	s.Require().Len(resp.Sessions, 2)
	s.Require().NotNil(resp.Sessions[0].IsCurrent)
	s.False(*resp.Sessions[0].IsCurrent)
	s.Require().NotNil(resp.Sessions[1].IsCurrent)
	s.True(*resp.Sessions[1].IsCurrent)
	s.Empty(resp.Sessions[1].UserDisplayName, "own sessions don't resolve the user's name")
	s.Equal("App A", resp.Sessions[1].Participants[0].AppName)
	s.Empty(resp.Links)
}

// A participant recorded under no organization unit sees only the sessions with a participant under none.
func (s *MgtServiceTestSuite) TestListOwnSessions_NoOUParticipant() {
	s.sessions.EXPECT().getSubjectParticipantByTokenFamily(mock.Anything, "user-1", "tfid-mine").
		Return(&Participant{SessionID: "sess-1", AppID: "app-a"}, nil)
	s.sessions.EXPECT().listLiveBySubject(mock.Anything, "user-1", new(""), mock.Anything, 30, 0).
		Return(onePage(), nil)

	resp, svcErr := s.svc.ListOwnSessions(selfContext("tfid-mine"), 30, 0)

	s.Require().Nil(svcErr)
	s.Empty(resp.Sessions)
}

// A token without a family, or one no participant holds, sees no session.
func (s *MgtServiceTestSuite) TestListOwnSessions_TokenWithoutAParticipantSeesNothing() {
	resp, svcErr := s.svc.ListOwnSessions(selfContext(""), 30, 0)
	s.Require().Nil(svcErr)
	s.Zero(resp.TotalResults)
	s.NotNil(resp.Sessions)
	s.Empty(resp.Sessions)

	s.sessions.EXPECT().getSubjectParticipantByTokenFamily(mock.Anything, "user-1", "tfid-gone").Return(nil, nil)
	resp, svcErr = s.svc.ListOwnSessions(selfContext("tfid-gone"), 30, 0)
	s.Require().Nil(svcErr)
	s.Zero(resp.TotalResults)
	s.Empty(resp.Sessions)
}

func (s *MgtServiceTestSuite) TestListOwnSessions_Errors() {
	s.Run("participant", func() {
		s.SetupTest()
		s.sessions.EXPECT().getSubjectParticipantByTokenFamily(mock.Anything, "user-1", "tfid-mine").
			Return(nil, errors.New("db down"))
		_, svcErr := s.svc.ListOwnSessions(selfContext("tfid-mine"), 30, 0)
		s.Equal(&tidcommon.InternalServerError, svcErr)
	})
	s.Run("listing", func() {
		s.SetupTest()
		s.sessions.EXPECT().getSubjectParticipantByTokenFamily(mock.Anything, "user-1", "tfid-mine").
			Return(&Participant{OUID: "ou-1"}, nil)
		s.sessions.EXPECT().listLiveBySubject(mock.Anything, "user-1", new("ou-1"), mock.Anything, 30, 0).
			Return(nil, errors.New("db down"))
		_, svcErr := s.svc.ListOwnSessions(selfContext("tfid-mine"), 30, 0)
		s.Equal(&tidcommon.InternalServerError, svcErr)
	})
}
