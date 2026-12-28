"""Add scalable outbox fields, versioning, idempotency, worker heartbeats, and indexes.

Revision ID: 0002_scalable_architecture
Revises: 0001_baseline
Create Date: 2026-12-28 00:01:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_scalable_architecture"
down_revision: Union[str, Sequence[str], None] = "0001_baseline"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("buyer_registrations") as batch_op:
        batch_op.add_column(
            sa.Column("version", sa.Integer(), nullable=False, server_default="1")
        )
        batch_op.create_index(
            "ix_buyer_registrations_company_name", ["company_name"], unique=False
        )
        batch_op.create_index(
            "ix_buyer_registrations_contact_name", ["contact_name"], unique=False
        )
        batch_op.create_index(
            "ix_buyer_registrations_business_email", ["business_email"], unique=False
        )
        batch_op.create_index(
            "ix_buyer_registrations_submitted_at", ["submitted_at"], unique=False
        )
        batch_op.create_index(
            "ix_buyer_registrations_is_deleted", ["is_deleted"], unique=False
        )
        batch_op.create_index(
            "ix_buyer_reg_is_deleted_submitted_at",
            ["is_deleted", "submitted_at"],
            unique=False,
        )

    with op.batch_alter_table("seller_registrations") as batch_op:
        batch_op.add_column(
            sa.Column("version", sa.Integer(), nullable=False, server_default="1")
        )
        batch_op.create_index(
            "ix_seller_registrations_company_name", ["company_name"], unique=False
        )
        batch_op.create_index(
            "ix_seller_registrations_contact_name", ["contact_name"], unique=False
        )
        batch_op.create_index(
            "ix_seller_registrations_business_email", ["business_email"], unique=False
        )
        batch_op.create_index(
            "ix_seller_registrations_submitted_at", ["submitted_at"], unique=False
        )
        batch_op.create_index(
            "ix_seller_registrations_is_deleted", ["is_deleted"], unique=False
        )
        batch_op.create_index(
            "ix_seller_reg_is_deleted_submitted_at",
            ["is_deleted", "submitted_at"],
            unique=False,
        )

    with op.batch_alter_table("google_sheets_sync_records") as batch_op:
        batch_op.add_column(
            sa.Column(
                "target_version", sa.Integer(), nullable=False, server_default="1"
            )
        )
        batch_op.add_column(
            sa.Column(
                "max_attempts", sa.Integer(), nullable=False, server_default="8"
            )
        )
        batch_op.add_column(
            sa.Column("next_retry_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.add_column(
            sa.Column("locked_by", sa.String(length=128), nullable=True)
        )
        batch_op.add_column(
            sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.create_index(
            "ix_google_sheets_sync_records_next_retry_at",
            ["next_retry_at"],
            unique=False,
        )
        batch_op.create_index(
            "ix_sync_status_next_retry",
            ["sync_status", "next_retry_at"],
            unique=False,
        )
        batch_op.create_index(
            "ix_sync_status_locked_until",
            ["sync_status", "locked_until"],
            unique=False,
        )

    with op.batch_alter_table("admin_audit_logs") as batch_op:
        batch_op.create_index(
            "ix_admin_audit_logs_created_at", ["created_at"], unique=False
        )

    op.create_table(
        "idempotency_keys",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("endpoint", sa.String(length=128), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
        sa.Column("request_hash", sa.String(length=64), nullable=False),
        sa.Column("registration_id", sa.String(length=32), nullable=False),
        sa.Column("registration_type", sa.String(length=16), nullable=False),
        sa.Column("response_payload", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "endpoint", "idempotency_key", name="uq_idempotency_endpoint_key"
        ),
    )
    op.create_index(
        "ix_idempotency_keys_created_at",
        "idempotency_keys",
        ["created_at"],
        unique=False,
    )

    op.create_table(
        "worker_heartbeats",
        sa.Column("worker_id", sa.String(length=128), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_heartbeat_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("processed_count", sa.Integer(), nullable=False),
        sa.Column("failed_count", sa.Integer(), nullable=False),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("worker_id"),
    )
    op.create_index(
        "ix_worker_heartbeats_last_heartbeat_at",
        "worker_heartbeats",
        ["last_heartbeat_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_table("worker_heartbeats")
    op.drop_table("idempotency_keys")

    with op.batch_alter_table("admin_audit_logs") as batch_op:
        batch_op.drop_index("ix_admin_audit_logs_created_at")

    with op.batch_alter_table("google_sheets_sync_records") as batch_op:
        batch_op.drop_index("ix_sync_status_locked_until")
        batch_op.drop_index("ix_sync_status_next_retry")
        batch_op.drop_index("ix_google_sheets_sync_records_next_retry_at")
        batch_op.drop_column("locked_until")
        batch_op.drop_column("locked_by")
        batch_op.drop_column("next_retry_at")
        batch_op.drop_column("max_attempts")
        batch_op.drop_column("target_version")

    with op.batch_alter_table("seller_registrations") as batch_op:
        batch_op.drop_index("ix_seller_reg_is_deleted_submitted_at")
        batch_op.drop_index("ix_seller_registrations_is_deleted")
        batch_op.drop_index("ix_seller_registrations_submitted_at")
        batch_op.drop_index("ix_seller_registrations_business_email")
        batch_op.drop_index("ix_seller_registrations_contact_name")
        batch_op.drop_index("ix_seller_registrations_company_name")
        batch_op.drop_column("version")

    with op.batch_alter_table("buyer_registrations") as batch_op:
        batch_op.drop_index("ix_buyer_reg_is_deleted_submitted_at")
        batch_op.drop_index("ix_buyer_registrations_is_deleted")
        batch_op.drop_index("ix_buyer_registrations_submitted_at")
        batch_op.drop_index("ix_buyer_registrations_business_email")
        batch_op.drop_index("ix_buyer_registrations_contact_name")
        batch_op.drop_index("ix_buyer_registrations_company_name")
        batch_op.drop_column("version")
