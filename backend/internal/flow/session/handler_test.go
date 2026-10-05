// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package session

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/suite"

	"github.com/thunder-id/thunderid/internal/system/security"
	tidcommon "github.com/thunder-id/thunderid/pkg/thunderidengine/common"
)

type HandlerTestSuite struct {
	suite.Suite
	svc *sessionMgtServiceInterfaceMock
	mux *http.ServeMux
}

func TestHandlerTestSuite(t *testing.T) {
	suite.Run(t, new(HandlerTestSuite))
}

func (s *HandlerTestSuite) SetupTest() {
	s.svc = newSessionMgtServiceInterfaceMock(s.T())
	s.mux = http.NewServeMux()
	registerRoutes(s.mux, newSessionMgtHandler(s.svc))
}

func (s *HandlerTestSuite) serve(r *http.Request) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	s.mux.ServeHTTP(w, r)
	return w
}

func userRequest(target string) *http.Request {
	ctx := security.WithSecurityContextTest(context.Background(),
		security.NewSecurityContextForTest("user-1", "", "", nil, nil))
	return httptest.NewRequest(http.MethodGet, target, nil).WithContext(ctx)
}

func (s *HandlerTestSuite) TestList_PassesTheFilterAndPage() {
	resp := &sessionListResponse{TotalResults: 45, StartIndex: 21, Sessions: []sessionResponse{}}
	s.svc.EXPECT().ListSessions(mock.Anything, "", "app-a", 20, 20).Return(resp, nil)

	w := s.serve(userRequest("/sessions?appId=app-a&limit=20&offset=20"))

	s.Equal(http.StatusOK, w.Code)
	var body sessionListResponse
	s.Require().NoError(json.Unmarshal(w.Body.Bytes(), &body))
	s.Equal(45, body.TotalResults)
	s.Equal(21, body.StartIndex)
}

func (s *HandlerTestSuite) TestList_DefaultPage() {
	s.svc.EXPECT().ListSessions(mock.Anything, "user-1", "", 30, 0).
		Return(&sessionListResponse{Sessions: []sessionResponse{}}, nil)

	w := s.serve(userRequest("/sessions?userId=user-1"))

	s.Equal(http.StatusOK, w.Code)
}

func (s *HandlerTestSuite) TestList_InvalidPagination() {
	cases := []struct {
		name     string
		query    string
		wantCode string
	}{
		{"limit not a number", "?userId=u&limit=x", ErrorInvalidLimit.Code},
		{"limit zero", "?userId=u&limit=0", ErrorInvalidLimit.Code},
		{"limit over max", "?userId=u&limit=101", ErrorInvalidLimit.Code},
		{"negative offset", "?userId=u&offset=-1", ErrorInvalidOffset.Code},
		{"offset not a number", "?userId=u&offset=x", ErrorInvalidOffset.Code},
	}
	for _, tc := range cases {
		s.Run(tc.name, func() {
			w := s.serve(userRequest("/sessions" + tc.query))

			s.Equal(http.StatusBadRequest, w.Code)
			s.Contains(w.Body.String(), tc.wantCode)
		})
	}
}

func (s *HandlerTestSuite) TestList_ServiceErrors() {
	cases := []struct {
		name       string
		svcErr     *tidcommon.ServiceError
		wantStatus int
	}{
		{"client error", &ErrorInvalidListFilter, http.StatusBadRequest},
		{"unauthorized", &tidcommon.ErrorUnauthorized, http.StatusForbidden},
		{"server error", &tidcommon.InternalServerError, http.StatusInternalServerError},
	}
	for _, tc := range cases {
		s.Run(tc.name, func() {
			s.svc.EXPECT().ListSessions(mock.Anything, "u", "", 30, 0).Return(nil, tc.svcErr).Once()

			w := s.serve(userRequest("/sessions?userId=u"))

			s.Equal(tc.wantStatus, w.Code)
			s.Contains(w.Body.String(), tc.svcErr.Code)
		})
	}
}

func (s *HandlerTestSuite) TestSelfList() {
	s.svc.EXPECT().ListOwnSessions(mock.Anything, 10, 0).
		Return(&sessionListResponse{TotalResults: 1, Sessions: []sessionResponse{{ID: "sess-1"}}}, nil)

	w := s.serve(userRequest("/users/me/sessions?limit=10"))

	s.Equal(http.StatusOK, w.Code)
	s.Contains(w.Body.String(), `"id":"sess-1"`)
}

func (s *HandlerTestSuite) TestSelfList_Errors() {
	s.Run("no subject", func() {
		w := s.serve(httptest.NewRequest(http.MethodGet, "/users/me/sessions", nil))
		s.Equal(http.StatusUnauthorized, w.Code)
	})
	s.Run("invalid limit", func() {
		w := s.serve(userRequest("/users/me/sessions?limit=0"))
		s.Equal(http.StatusBadRequest, w.Code)
	})
	s.Run("service error", func() {
		s.svc.EXPECT().ListOwnSessions(mock.Anything, 30, 0).Return(nil, &tidcommon.InternalServerError).Once()
		w := s.serve(userRequest("/users/me/sessions"))
		s.Equal(http.StatusInternalServerError, w.Code)
	})
}

func (s *HandlerTestSuite) TestPreflight() {
	for _, path := range []string{"/sessions", "/users/me/sessions"} {
		w := s.serve(httptest.NewRequest(http.MethodOptions, path, nil))
		s.Equal(http.StatusNoContent, w.Code, path)
	}
}
