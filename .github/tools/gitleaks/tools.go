//go:build tools

// Package tools pins the gitleaks version that every secret scan builds (.github/actions/gitleaks).
// The version lives in go.mod only; Dependabot (gomod) updates it, go.sum verifies the source.
package tools

import _ "github.com/zricethezav/gitleaks/v8"
