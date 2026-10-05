// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package session

import (
	"fmt"
	"net/http"

	"github.com/thunder-id/thunderid/internal/entity"
	"github.com/thunder-id/thunderid/internal/entitytype"
	"github.com/thunder-id/thunderid/internal/system/database/provider"
	"github.com/thunder-id/thunderid/internal/system/eventlistener"
	"github.com/thunder-id/thunderid/internal/system/log"
	"github.com/thunder-id/thunderid/internal/system/middleware"
)

// Initialize builds the SSO session Service and the hook that installs its termination listener.
// Store construction stays inside this package: callers receive only the Service and never hold a
// store. Timeouts fall back per field to the built-in
// defaults so an unset (zero) value never makes sessions expire immediately.
func Initialize(dbProvider provider.DBProviderInterface, deploymentID string,
	timeouts Timeouts, criteriaRevoker CriteriaRevoker, ouEligibility OUEligibility) (Service, TerminationHook, error) {
	transactioner, err := dbProvider.GetRuntimePersistentDBTransactioner()
	if err != nil {
		return nil, nil, fmt.Errorf(
			"failed to get runtime persistent DB transactioner for the SSO session service: %w", err)
	}

	def := DefaultTimeouts()
	if timeouts.Idle <= 0 {
		timeouts.Idle = def.Idle
	}
	if timeouts.Absolute <= 0 {
		timeouts.Absolute = def.Absolute
	}
	if timeouts.ActivityRefresh <= 0 {
		timeouts.ActivityRefresh = def.ActivityRefresh
	}

	store := newStore(dbProvider, deploymentID)
	svc := &service{
		store:            store,
		resolver:         newResolver(store),
		transactioner:    transactioner,
		criteriaRevoker:  criteriaRevoker,
		ouEligibility:    ouEligibility,
		terminationTopic: eventlistener.NewTopic[TerminatedSession]("session.terminated"),
		timeouts:         timeouts,
		logger:           log.GetLogger().With(log.String(log.LoggerKeyComponentName, "SSOSessionService")),
	}
	return svc, svc.terminationTopic.Hook(), nil
}

// RegisterManagementRoutes registers the session management API routes, which list live SSO sessions. It is
// the second phase of initialization: the server calls it once the application service exists, since the
// application package depends on this one. sessions is the Service that Initialize returned. The entity,
// entity type and application services resolve the names shown with each session.
func RegisterManagementRoutes(mux *http.ServeMux, sessions Service, entities entity.EntityServiceInterface,
	entityTypes entitytype.EntityTypeServiceInterface, apps applicationProvider) error {
	lister, ok := sessions.(sessionLister)
	if !ok {
		return fmt.Errorf("the session service does not support listing sessions")
	}
	registerRoutes(mux, newSessionMgtHandler(newSessionMgtService(lister, entities, entityTypes, apps)))
	return nil
}

// registerRoutes registers the routes for session management operations.
func registerRoutes(mux *http.ServeMux, handler *sessionMgtHandler) {
	opts := middleware.CORSOptions{
		AllowedMethods:   []string{"GET"},
		AllowedHeaders:   middleware.DefaultAllowedHeaders,
		AllowCredentials: true,
		MaxAge:           600,
	}
	mux.HandleFunc(middleware.WithCORS("GET /sessions", handler.HandleSessionListRequest, opts))
	mux.HandleFunc(middleware.WithCORS("OPTIONS /sessions", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}, opts))
	mux.HandleFunc(middleware.WithCORS("GET /users/me/sessions", handler.HandleSelfSessionListRequest, opts))
	mux.HandleFunc(middleware.WithCORS("OPTIONS /users/me/sessions", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}, opts))
}
