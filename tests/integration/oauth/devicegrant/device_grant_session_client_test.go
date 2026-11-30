// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package devicegrant

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/thunder-id/thunderid/tests/integration/testutils"
)

// deviceClientUserAgent is the User-Agent the device sends, distinct from the one the browser that enters
// the user code sends.
const deviceClientUserAgent = "ThunderID-Integration/1.0 (device)"

// TestDeviceGrantSessionRecordsTheDevice verifies a device grant login's session records the device that
// requested authorization, not the browser that approved it.
func (ts *DeviceGrantTestSuite) TestDeviceGrantSessionRecordsTheDevice() {
	authStatus, authResponse, _ := ts.deviceAuthorizeFrom("openid", deviceGrantClientID, deviceGrantClientSecret,
		deviceClientUserAgent)
	ts.Require().Equal(http.StatusOK, authStatus, "device authorization error: %s: %s",
		authResponse.Error, authResponse.ErrorDescription)

	codePrompt := ts.startDeviceGrantFlow()
	authPrompt, err := testutils.ExecuteAuthenticationFlow(codePrompt.ExecutionID,
		map[string]string{"user_code": authResponse.UserCode}, "device-code-submit", codePrompt.ChallengeToken)
	ts.Require().NoError(err)
	completed, err := testutils.ExecuteAuthenticationFlow(authPrompt.ExecutionID, map[string]string{
		"username": deviceGrantUsername,
		"password": deviceGrantPassword,
	}, "action_credentials", authPrompt.ChallengeToken)
	ts.Require().NoError(err)
	ts.Require().Equal("COMPLETE", completed.FlowStatus)

	assertionClaims, err := testutils.DecodeJWT(completed.Assertion)
	ts.Require().NoError(err)
	sid, _ := assertionClaims.Additional["sid"].(string)
	ts.Require().NotEmpty(sid, "the assertion must name the login's session")

	out, err := testutils.QueryRuntimeDB(fmt.Sprintf(
		`SELECT PROPERTIES FROM "SESSION" WHERE SESSION_ID = '%s';`, sid))
	ts.Require().NoError(err, "failed to read the session properties")
	var properties map[string]string
	ts.Require().NoError(json.Unmarshal([]byte(out), &properties), "PROPERTIES must be one JSON document: %s", out)
	ts.Equal(deviceClientUserAgent, properties["userAgent"], "the session records the device")
	// The suite trusts no proxy, so the client IP is the address the test connects from.
	ts.Contains([]string{"127.0.0.1", "::1"}, properties["creationIp"])
	ts.Equal(properties["creationIp"], properties["lastActiveIp"])
}
