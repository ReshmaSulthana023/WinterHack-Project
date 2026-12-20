# AWS Deployment & Security Checklist (PRD Appendix B)

NEXUS v2.0 is designed to run locally with zero cloud dependencies (SQLite + local raw-artifact directory) and deploy cleanly onto AWS using `infra/template.yaml` (AWS SAM).

## Architecture Overview
- **Frontend**: Built static React/Vite bundle (`frontend/dist`) hosted via **AWS Amplify Hosting** or **S3 + CloudFront**.
- **API & Graph Engine**: **Amazon API Gateway (HTTP API)** -> **AWS Lambda** running FastAPI (`mangum`) + NetworkX (`nexus.api.lambda_handler.api_handler`).
- **Ingestion Pipeline**: **AWS Lambda** (`nexus.api.lambda_handler.scheduled_ingestion_handler`) triggered manually or via **Amazon EventBridge Scheduler** (disabled by default).
- **Raw Data Lake**: Encrypted **Amazon S3** bucket (`raw/<connector_id>/<YYYY-MM-DD>/<run_id>.<ext>`).
- **Database Upgrade Path**: Local SQLite -> **Amazon RDS for PostgreSQL + PostGIS** using `infra/db/schema.sql`.
- **Secrets & Observability**: **AWS Secrets Manager** for external API credentials + **Amazon CloudWatch** logs and error alarms.

## Quick SAM Deploy
```bash
cd infra
sam build --template-file template.yaml
sam deploy --guided --parameter-overrides AdminApiKey=<YOUR_STRONG_KEY> EnableScheduledIngestion=DISABLED
```

## Appendix B Checklist
1. Create AWS account and enable MFA for administrative users.
2. Deploy least-privilege IAM roles (provided in `infra/template.yaml`).
3. Verify S3 buckets block public access and enforce server-side encryption.
4. Keep `EnableScheduledIngestion=DISABLED` until external provider rate limits, API terms, and ODbL/open-data attribution obligations are reviewed.
5. Store any external provider tokens in AWS Secrets Manager (`nexus/<env>/external-source-credentials`), never in source code or frontend bundles.
6. Confirm CloudWatch alarm `nexus-ingestion-errors-<env>` routes to an operator notification topic before production use.
