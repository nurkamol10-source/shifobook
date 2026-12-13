import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Private S3/R2/MinIO client for lab PDFs. Objects are never public: reads only
 * happen through short-lived presigned GET URLs (60 s by default).
 */
@Injectable()
export class S3Service implements OnModuleInit {
  private readonly logger = new Logger(S3Service.name);
  private readonly client: S3Client;
  readonly bucket: string;
  private readonly presignExpiresSeconds: number;

  constructor(configService: ConfigService) {
    this.bucket = configService.getOrThrow<string>('S3_BUCKET');
    this.presignExpiresSeconds = Number(
      configService.get<string>('S3_PRESIGN_EXPIRES_SECONDS') ?? 60,
    );
    const forcePathStyle = configService.get<boolean | string>('S3_FORCE_PATH_STYLE');
    this.client = new S3Client({
      endpoint: configService.getOrThrow<string>('S3_ENDPOINT'),
      region: configService.getOrThrow<string>('S3_REGION'),
      forcePathStyle: forcePathStyle === true || forcePathStyle === 'true',
      credentials: {
        accessKeyId: configService.getOrThrow<string>('S3_ACCESS_KEY'),
        secretAccessKey: configService.getOrThrow<string>('S3_SECRET_KEY'),
      },
      maxAttempts: 2,
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureBucket();
    } catch (error) {
      // MinIO may still be starting; the health check reports storage status.
      this.logger.warn(`Object storage not ready yet: ${(error as Error).message}`);
    }
  }

  /** Creates the bucket without an ACL, i.e. private by default. */
  async ensureBucket(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Created private object-storage bucket "${this.bucket}"`);
    }
  }

  async putPrivatePdf(key: string, body: Buffer): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: 'application/pdf',
        ContentLength: body.length,
        // Server-side encryption at rest. MinIO accepts AES256 for SSE-S3.
        ServerSideEncryption: 'AES256',
      }),
    );
  }

  async presignGet(key: string, expiresInSeconds = this.presignExpiresSeconds): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: expiresInSeconds,
    });
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  /** Health probe used by `GET /health`; bounded so a hung S3 cannot stall it. */
  async ping(timeoutMs = 3_000): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const probe = this.client
        .send(new HeadBucketCommand({ Bucket: this.bucket }))
        .then(() => true)
        .catch(() => false);
      const timeout = new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      });
      return await Promise.race([probe, timeout]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  get defaultExpiresInSeconds(): number {
    return this.presignExpiresSeconds;
  }
}
