package middleware

import (
	"log"
	"net/http"
	"time"
)

// Logger is a canonical Go middleware (Google/Apple standard).
// It wraps an http.Handler and injects logic before and after the request.
func Logger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()

		// Call the next handler in the chain
		next.ServeHTTP(w, r)

		log.Printf("[%s] %s - %v", r.Method, r.URL.Path, time.Since(start))
	})
}
