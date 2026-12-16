package storage

import (
	"context"
	"fmt"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	
	platformConfig "github.com/cbeats/platform/internal/config"
)

// R2Storage provides an interface to interact with Cloudflare R2
type R2Storage struct {
	client     *s3.Client
	presign    *s3.PresignClient
	bucketName string
}

// NewR2Storage initializes the AWS SDK for Cloudflare R2
func NewR2Storage(ctx context.Context, cfg *platformConfig.Config) (*R2Storage, error) {
	if cfg.R2AccountID == "" || cfg.R2AccessKeyID == "" || cfg.R2SecretAccessKey == "" || cfg.R2BucketName == "" {
		return nil, fmt.Errorf("missing R2 credentials in configuration")
	}

	r2Resolver := aws.EndpointResolverWithOptionsFunc(func(service, region string, options ...interface{}) (aws.Endpoint, error) {
		return aws.Endpoint{
			URL: fmt.Sprintf("https://%s.r2.cloudflarestorage.com", cfg.R2AccountID),
		}, nil
	})

	awsCfg, err := config.LoadDefaultConfig(ctx,
		config.WithEndpointResolverWithOptions(r2Resolver),
		config.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(cfg.R2AccessKeyID, cfg.R2SecretAccessKey, "")),
		config.WithRegion("auto"),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to load aws config for r2: %w", err)
	}

	s3Client := s3.NewFromConfig(awsCfg)
	presignClient := s3.NewPresignClient(s3Client)

	return &R2Storage{
		client:     s3Client,
		presign:    presignClient,
		bucketName: cfg.R2BucketName,
	}, nil
}

// GeneratePresignedPutURL generates a PUT URL for uploading a file to R2 directly from the browser
func (r *R2Storage) GeneratePresignedPutURL(ctx context.Context, objectKey string, contentType string) (string, error) {
	presignedReq, err := r.presign.PresignPutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(r.bucketName),
		Key:         aws.String(objectKey),
		ContentType: aws.String(contentType),
	}, func(opts *s3.PresignOptions) {
		opts.Expires = 15 * time.Minute
	})

	if err != nil {
		return "", fmt.Errorf("failed to generate presigned PUT url: %w", err)
	}

	return presignedReq.URL, nil
}

// GeneratePresignedGetURL generates a GET URL for downloading a file from R2 directly from the browser
func (r *R2Storage) GeneratePresignedGetURL(ctx context.Context, objectKey string) (string, error) {
	presignedReq, err := r.presign.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(r.bucketName),
		Key:    aws.String(objectKey),
	}, func(opts *s3.PresignOptions) {
		opts.Expires = 15 * time.Minute
	})

	if err != nil {
		return "", fmt.Errorf("failed to generate presigned GET url: %w", err)
	}

	return presignedReq.URL, nil
}
