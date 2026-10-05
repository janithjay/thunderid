// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package session

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRegisterManagementRoutes(t *testing.T) {
	mux := http.NewServeMux()

	err := RegisterManagementRoutes(mux, &service{}, nil, nil, newApplicationProviderMock(t))

	require.NoError(t, err)
	for _, path := range []string{"/sessions", "/users/me/sessions"} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest(http.MethodOptions, path, nil))
		assert.Equal(t, http.StatusNoContent, w.Code, path)
	}
}

// A Service that can't list sessions, such as a mock of the interface, is refused rather than registered.
func TestRegisterManagementRoutes_ServiceWithoutListing(t *testing.T) {
	mux := http.NewServeMux()

	err := RegisterManagementRoutes(mux, NewServiceMock(t), nil, nil, newApplicationProviderMock(t))

	assert.ErrorContains(t, err, "does not support listing sessions")
}
