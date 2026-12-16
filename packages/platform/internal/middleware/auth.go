package middleware

import (
	"context"
	"log"
	"net/http"
	"strings"

	"github.com/MicahParks/keyfunc/v2"
	"github.com/golang-jwt/jwt/v5"
)

// contextKey is a custom type used for context keys to prevent collisions.
type contextKey string

const (
	// UserIDKey is the key used to store the authenticated user's UUID in the context.
	UserIDKey contextKey = "user_id"
)

// RequireAuth validates the Supabase JWT present in the Authorization header.
// Es nutzt die JWKS (JSON Web Key Set) Keys von Supabase zur Verifizierung von ES256/RS256 Tokens.
func RequireAuth(jwks *keyfunc.JWKS) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" {
				http.Error(w, `{"error":"missing authorization header"}`, http.StatusUnauthorized)
				return
			}

			// The header should be in the format: "Bearer <token>"
			parts := strings.Split(authHeader, " ")
			if len(parts) != 2 || parts[0] != "Bearer" {
				http.Error(w, `{"error":"invalid authorization format"}`, http.StatusUnauthorized)
				return
			}

			tokenString := parts[1]

			// Parse and validate the JWT signature using the JWKS keys
			token, err := jwt.Parse(tokenString, jwks.Keyfunc)

			if err != nil || !token.Valid {
				log.Printf("[Auth] JWT Validation failed. Err: %v", err)
				http.Error(w, `{"error":"invalid or expired token"}`, http.StatusUnauthorized)
				return
			}

			// Extract the claims (payload) from the token.
			claims, ok := token.Claims.(jwt.MapClaims)
			if !ok {
				http.Error(w, `{"error":"invalid token claims"}`, http.StatusUnauthorized)
				return
			}

			// Supabase stores the user's UUID in the "sub" (subject) field.
			subject, ok := claims["sub"].(string)
			if !ok || subject == "" {
				http.Error(w, `{"error":"missing subject in token"}`, http.StatusUnauthorized)
				return
			}

			// Inject the user ID into the request context.
			ctx := context.WithValue(r.Context(), UserIDKey, subject)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// GetUserID is a helper function to easily retrieve the user ID from the request context.
func GetUserID(ctx context.Context) (string, bool) {
	userID, ok := ctx.Value(UserIDKey).(string)
	return userID, ok
}
