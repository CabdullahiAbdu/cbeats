package middleware

import (
	"net/http"
	"strings"
)

// CORS restricts cross-origin API access to configured allowed origins.
func CORS(allowedOriginsCSV string, next http.Handler) http.Handler {
	allowedSet := make(map[string]struct{})
	for _, raw := range strings.Split(allowedOriginsCSV, ",") {
		origin := strings.TrimSpace(raw)
		if origin != "" {
			allowedSet[origin] = struct{}{}
		}
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Origin")
		origin := r.Header.Get("Origin")

		if origin != "" {
			if _, ok := allowedSet[origin]; ok {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Range, x-storage-path")
				w.Header().Set("Access-Control-Max-Age", "3600")
			} else if r.Method == http.MethodOptions {
				http.Error(w, "CORS origin forbidden", http.StatusForbidden)
				return
			}
		}

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}
