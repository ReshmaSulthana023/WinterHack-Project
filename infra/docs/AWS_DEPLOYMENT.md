# AWS Deployment & Security Checklist (PRD Appendix B)

NEXUS v2.0 is designed to run locally with zero cloud dependencies (SQLite + local raw-artifact directory) and deploy cleanly onto AWS using `infra/template.yaml` (AWS SAM).

## Architecture Overview
- **Frontend**: Built static React/Vite bundle (`frontend/dist`) hosted via **AWS Amplify Hosting** or **S3 + CloudFront**.
- **API & Graph Engine**: **Amazon API Gateway (HTTP API)** -> **AWS Lambda** running FastAPI (`mangum`) + NetworkX (`nexus.api.lambda_handler.api_handler`).
- **Ingestion Pipeline**: **AWS Lambda** (`nexus.api.lambda_handler.scheduled_ingestion_handler`) triggered manually or via **Amazon EventBridge Scheduler** (disabled by default).
- **Raw Data Lake**: Encrypted **Amazon S3** bucket (`raw/<connector_id>/<YYYY-MM-DD>/<run_id>.<ext>`).
- **Database Upgrade Path**: Local SQLite -> **Amazon RDS for PostgreSQL + PostGIS** using `infra/db/schema.sql`.
- **Secrets & Observability**: **AWS Secrets Manager** for external API credentials + **Amazon CloudWatch** logs and error alarms.

## Deploy the AWS-Hosted App (Windows PowerShell)

The SAM stack creates a private S3 bucket for the built frontend and a CloudFront
distribution with an origin access control. CloudFront serves the site and forwards
`/api/*` requests to API Gateway, so the browser uses the same origin for both.

1. Configure an AWS CLI profile locally. Do not paste AWS credentials into source code
   or chat:

   ```powershell
   aws configure sso --profile nexus
   aws sso login --profile nexus
   $env:AWS_PROFILE = "nexus"
   ```

2. Deploy the backend and AWS resources:

   ```powershell
   Set-Location .\infra
   sam build --template-file template.yaml
   sam deploy --guided --profile nexus --region ap-south-1
   ```

   Provide a strong, unique `AdminApiKey` when prompted, keep scheduled ingestion
   disabled, and do not save the admin key in `samconfig.toml` or commit that file.

3. Use the stack outputs `FrontendBucketName` and `CloudFrontDistributionId` to publish
   the frontend:

   ```powershell
   Set-Location ..\frontend
   npm ci
   npm run build
   aws s3 sync .\dist s3://<FrontendBucketName> --delete --profile nexus
   aws cloudfront create-invalidation --distribution-id <CloudFrontDistributionId> --paths "/*" --profile nexus
   ```

4. Open the `FrontendUrl` stack output after CloudFront finishes deploying.

The current Lambda repository uses SQLite at `/tmp/nexus.db`; this is suitable only
for a prototype because Lambda storage is temporary and is not shared across instances.
The SAM stack stores raw artifacts in S3, but normalized application data is not yet
persisted in RDS. Add a durable database adapter before using this deployment for
production or shared operator data.

## Appendix B Checklist
1. Create AWS account and enable MFA for administrative users.
2. Deploy least-privilege IAM roles (provided in `infra/template.yaml`).
3. Verify S3 buckets block public access and enforce server-side encryption.
4. Keep `EnableScheduledIngestion=DISABLED` until external provider rate limits, API terms, and ODbL/open-data attribution obligations are reviewed.
5. Store any external provider tokens in AWS Secrets Manager (`nexus/<env>/external-source-credentials`), never in source code or frontend bundles.
6. Confirm CloudWatch alarm `nexus-ingestion-errors-<env>` routes to an operator notification topic before production use.
