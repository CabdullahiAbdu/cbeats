package main

import (
	"fmt"
	"log"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

func main() {
	secretStr := os.Getenv("SUPABASE_JWT_SECRET")
	if secretStr == "" {
		log.Fatal("SUPABASE_JWT_SECRET environment variable is required")
	}
	secret := []byte(secretStr)
	userId := uuid.New().String()

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub": userId,
		"exp": time.Now().Add(time.Hour * 24).Unix(),
	})

	tokenString, err := token.SignedString(secret)
	if err != nil {
		panic(err)
	}

	fmt.Printf("Generated Mock Token for User %s:\n%s\n", userId, tokenString)
}
