"""Raw data lake preservation (local S3-mirror or Amazon S3)."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

from nexus.config import Settings


class RawArtifactStore(Protocol):
    def save_raw(
        self, connector_id: str, run_id: str, content: bytes, extension: str
    ) -> str: ...


class LocalRawArtifactStore:
    """Persists unmodified raw source responses/files under a date-partitioned directory."""

    def __init__(self, base_dir: Path) -> None:
        self.base_dir = base_dir
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def save_raw(
        self, connector_id: str, run_id: str, content: bytes, extension: str
    ) -> str:
        date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        ext = extension.lstrip(".") or "dat"
        target_dir = self.base_dir / "raw" / connector_id / date_str
        target_dir.mkdir(parents=True, exist_ok=True)
        target_path = target_dir / f"{run_id}.{ext}"
        target_path.write_bytes(content)
        return str(target_path)


class S3RawArtifactStore:
    """Persists unmodified raw source responses/files to Amazon S3."""

    def __init__(self, bucket: str, region: str) -> None:
        try:
            import boto3  # type: ignore
        except ImportError as exc:
            raise RuntimeError(
                "boto3 is required when NEXUS_RAW_STORE_BACKEND=s3"
            ) from exc
        self.bucket = bucket
        self.client = boto3.client("s3", region_name=region)

    def save_raw(
        self, connector_id: str, run_id: str, content: bytes, extension: str
    ) -> str:
        date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        ext = extension.lstrip(".") or "dat"
        key = f"raw/{connector_id}/{date_str}/{run_id}.{ext}"
        self.client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=content,
            ServerSideEncryption="AES256",
        )
        return f"s3://{self.bucket}/{key}"


def create_raw_store(settings: Settings) -> RawArtifactStore:
    if settings.raw_store_backend.lower() == "s3" and settings.s3_bucket:
        return S3RawArtifactStore(bucket=settings.s3_bucket, region=settings.aws_region)
    return LocalRawArtifactStore(base_dir=settings.local_raw_dir)
