package auth

import (
	"context"
	"fmt"
	"time"

	"github.com/cbeats/platform/internal/database"
)

// Repository handles database interactions for the Auth/User module.
type Repository struct {
	db *database.Database
}

// NewRepository creates a new Auth repository.
func NewRepository(db *database.Database) *Repository {
	return &Repository{db: db}
}

// GetUserKeysByEmail retrieves the user's encrypted keys for login.
// Since Supabase handles the actual authentication, this is just to fetch the keys
// after a successful Supabase login.
func (r *Repository) GetUserKeysByEmail(ctx context.Context, email string) (map[string]string, error) {
	query := `SELECT encrypted_pk_password, encrypted_pk_mnemonic, x25519_public_key, mlkem_public_key 
	          FROM users WHERE email = $1 LIMIT 1`
	
	var encPw, encMnemonic, x25519, mlkem string
	err := r.db.Pool.QueryRow(ctx, query, email).Scan(&encPw, &encMnemonic, &x25519, &mlkem)
	if err != nil {
		return nil, fmt.Errorf("failed to query user keys: %w", err)
	}

	return map[string]string{
		"encrypted_pk_password": encPw,
		"encrypted_pk_mnemonic": encMnemonic,
		"x25519_public_key":     x25519,
		"mlkem_public_key":      mlkem,
	}, nil
}

// InitUser creates a new user record with all their cryptographic material.
func (r *Repository) InitUser(ctx context.Context, supabaseAuthID string, payload InitUserRequest) error {
	query := `
		INSERT INTO users (
			supabase_auth_id,
			email,
			x25519_public_key,
			mlkem_public_key,
			encrypted_pk_password,
			encrypted_pk_mnemonic,
			created_at,
			updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $7
		)
	`
	
	now := time.Now()
	
	_, err := r.db.Pool.Exec(ctx, query,
		supabaseAuthID,
		payload.Email,
		payload.X25519PublicKey,
		payload.MLKEMPublicKey,
		payload.EncryptedPKPassword,
		payload.EncryptedPKMnemonic,
		now,
	)
	
	if err != nil {
		return fmt.Errorf("failed to insert user crypto keys: %w", err)
	}
	
	return nil
}

// SetRecoveryStatus sets the unlocks_at time and the cancel token for a user.
func (r *Repository) SetRecoveryStatus(ctx context.Context, email string, unlocksAt time.Time, cancelToken string) error {
	query := `UPDATE users SET recovery_unlocks_at = $1, recovery_cancel_token = $2, recovery_link_sent = false WHERE email = $3`
	_, err := r.db.Pool.Exec(ctx, query, unlocksAt, cancelToken, email)
	return err
}

type MaturedRecovery struct {
	Email string
}

// GetMaturedRecoveries returns users whose recovery time has passed and no link was sent yet.
func (r *Repository) GetMaturedRecoveries(ctx context.Context) ([]MaturedRecovery, error) {
	query := `SELECT email FROM users WHERE recovery_unlocks_at <= NOW() AND recovery_cancel_token IS NOT NULL AND recovery_link_sent = false`
	rows, err := r.db.Pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var matured []MaturedRecovery
	for rows.Next() {
		var mr MaturedRecovery
		if err := rows.Scan(&mr.Email); err != nil {
			return nil, err
		}
		matured = append(matured, mr)
	}
	return matured, nil
}

// MarkRecoveryLinkSent marks that the Supabase magic link was sent.
func (r *Repository) MarkRecoveryLinkSent(ctx context.Context, email string) error {
	query := `UPDATE users SET recovery_link_sent = true WHERE email = $1`
	_, err := r.db.Pool.Exec(ctx, query, email)
	return err
}

// CancelRecovery unsets the recovery state using the cancel token.
func (r *Repository) CancelRecovery(ctx context.Context, cancelToken string) error {
	query := `UPDATE users SET recovery_unlocks_at = NULL, recovery_cancel_token = NULL, recovery_link_sent = false WHERE recovery_cancel_token = $1`
	res, err := r.db.Pool.Exec(ctx, query, cancelToken)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return fmt.Errorf("invalid or expired token")
	}
	return nil
}

type RecoveryState struct {
	UnlocksAt *time.Time
	CancelToken *string
}

// GetRecoveryState retrieves the current recovery state for an email.
func (r *Repository) GetRecoveryState(ctx context.Context, email string) (RecoveryState, error) {
	query := `SELECT recovery_unlocks_at, recovery_cancel_token FROM users WHERE email = $1`
	var state RecoveryState
	err := r.db.Pool.QueryRow(ctx, query, email).Scan(&state.UnlocksAt, &state.CancelToken)
	return state, err
}

// CompleteRecovery updates the Wrap 1 and clears the recovery state.
func (r *Repository) CompleteRecovery(ctx context.Context, email, newEncryptedPkPassword string) error {
	query := `UPDATE users SET encrypted_pk_password = $1, recovery_unlocks_at = NULL, recovery_cancel_token = NULL, recovery_link_sent = false WHERE email = $2`
	_, err := r.db.Pool.Exec(ctx, query, newEncryptedPkPassword, email)
	return err
}

// GetRecoveryStateByUserID retrieves the current recovery state for a supabase_auth_id.
func (r *Repository) GetRecoveryStateByUserID(ctx context.Context, userID string) (RecoveryState, error) {
	query := `SELECT recovery_unlocks_at, recovery_cancel_token FROM users WHERE supabase_auth_id = $1`
	var state RecoveryState
	err := r.db.Pool.QueryRow(ctx, query, userID).Scan(&state.UnlocksAt, &state.CancelToken)
	return state, err
}

// GetUserKeysByUserID retrieves the user's encrypted keys by supabase_auth_id.
func (r *Repository) GetUserKeysByUserID(ctx context.Context, userID string) (map[string]string, error) {
	query := `SELECT encrypted_pk_password, encrypted_pk_mnemonic, x25519_public_key, mlkem_public_key 
	          FROM users WHERE supabase_auth_id = $1 LIMIT 1`
	
	var encPw, encMnemonic, x25519, mlkem string
	err := r.db.Pool.QueryRow(ctx, query, userID).Scan(&encPw, &encMnemonic, &x25519, &mlkem)
	if err != nil {
		return nil, fmt.Errorf("failed to query user keys: %w", err)
	}

	return map[string]string{
		"encrypted_pk_password": encPw,
		"encrypted_pk_mnemonic": encMnemonic,
		"x25519_public_key":     x25519,
		"mlkem_public_key":      mlkem,
	}, nil
}

// CompleteRecoveryByUserID updates the Wrap 1 and clears the recovery state by supabase_auth_id.
func (r *Repository) CompleteRecoveryByUserID(ctx context.Context, userID, newEncryptedPkPassword string) error {
	query := `UPDATE users SET encrypted_pk_password = $1, recovery_unlocks_at = NULL, recovery_cancel_token = NULL, recovery_link_sent = false WHERE supabase_auth_id = $2`
	_, err := r.db.Pool.Exec(ctx, query, newEncryptedPkPassword, userID)
	return err
}
