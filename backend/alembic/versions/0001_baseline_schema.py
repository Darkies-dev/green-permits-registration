"""Baseline schema matching existing SQLite tables before scalability upgrade.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-28 00:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0001_baseline"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "buyer_registrations",
        sa.Column("company_name", sa.String(length=255), nullable=False),
        sa.Column("business_type", sa.String(length=100), nullable=False),
        sa.Column("industry_sector", sa.String(length=255), nullable=False),
        sa.Column("company_website", sa.String(length=500), nullable=True),
        sa.Column("contact_name", sa.String(length=255), nullable=False),
        sa.Column("designation", sa.String(length=255), nullable=True),
        sa.Column("business_email", sa.String(length=255), nullable=False),
        sa.Column("phone_number", sa.String(length=32), nullable=False),
        sa.Column("alternate_phone_number", sa.String(length=32), nullable=True),
        sa.Column("material_categories", sa.JSON(), nullable=False),
        sa.Column("other_material_details", sa.Text(), nullable=True),
        sa.Column("material_specifications", sa.Text(), nullable=False),
        sa.Column("required_quantity", sa.Float(), nullable=False),
        sa.Column("unit", sa.String(length=64), nullable=False),
        sa.Column("purchase_frequency", sa.String(length=64), nullable=False),
        sa.Column("target_price_range", sa.String(length=255), nullable=True),
        sa.Column("additional_material_requirements", sa.Text(), nullable=True),
        sa.Column("state", sa.String(length=100), nullable=False),
        sa.Column("city", sa.String(length=150), nullable=False),
        sa.Column("pin_code", sa.String(length=6), nullable=False),
        sa.Column("delivery_address", sa.Text(), nullable=False),
        sa.Column("additional_information", sa.Text(), nullable=True),
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("registration_id", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "is_deleted",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_by", sa.String(length=150), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_buyer_registrations_registration_id",
        "buyer_registrations",
        ["registration_id"],
        unique=True,
    )

    op.create_table(
        "seller_registrations",
        sa.Column("company_name", sa.String(length=255), nullable=False),
        sa.Column("business_type", sa.String(length=100), nullable=False),
        sa.Column("other_business_type", sa.String(length=255), nullable=True),
        sa.Column("industry_sector", sa.String(length=255), nullable=False),
        sa.Column("company_website", sa.String(length=500), nullable=True),
        sa.Column("contact_name", sa.String(length=255), nullable=False),
        sa.Column("designation", sa.String(length=255), nullable=True),
        sa.Column("business_email", sa.String(length=255), nullable=False),
        sa.Column("phone_number", sa.String(length=32), nullable=False),
        sa.Column("alternate_phone_number", sa.String(length=32), nullable=True),
        sa.Column("material_categories", sa.JSON(), nullable=False),
        sa.Column("other_material_details", sa.Text(), nullable=True),
        sa.Column("material_specifications", sa.Text(), nullable=False),
        sa.Column("available_quantity", sa.Float(), nullable=False),
        sa.Column("unit", sa.String(length=64), nullable=False),
        sa.Column("minimum_order_quantity", sa.Float(), nullable=False),
        sa.Column("supply_frequency", sa.String(length=64), nullable=False),
        sa.Column("indicative_price", sa.String(length=255), nullable=True),
        sa.Column("certifications", sa.Text(), nullable=True),
        sa.Column("additional_material_info", sa.Text(), nullable=True),
        sa.Column("state", sa.String(length=100), nullable=False),
        sa.Column("city", sa.String(length=150), nullable=False),
        sa.Column("pin_code", sa.String(length=6), nullable=False),
        sa.Column("facility_address", sa.Text(), nullable=False),
        sa.Column("additional_information", sa.Text(), nullable=True),
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("registration_id", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "is_deleted",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deleted_by", sa.String(length=150), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_seller_registrations_registration_id",
        "seller_registrations",
        ["registration_id"],
        unique=True,
    )

    op.create_table(
        "google_sheets_sync_records",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("registration_id", sa.String(length=32), nullable=False),
        sa.Column("registration_type", sa.String(length=16), nullable=False),
        sa.Column("sync_status", sa.String(length=16), nullable=False),
        sa.Column("attempt_count", sa.Integer(), nullable=False),
        sa.Column("last_attempt_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "operation",
            sa.String(length=16),
            nullable=False,
            server_default="upsert",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_google_sheets_sync_records_registration_id",
        "google_sheets_sync_records",
        ["registration_id"],
        unique=True,
    )
    op.create_index(
        "ix_google_sheets_sync_records_sync_status",
        "google_sheets_sync_records",
        ["sync_status"],
        unique=False,
    )

    op.create_table(
        "revoked_employee_tokens",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("jti", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_revoked_employee_tokens_jti",
        "revoked_employee_tokens",
        ["jti"],
        unique=True,
    )

    op.create_table(
        "admin_audit_logs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("admin_username", sa.String(length=150), nullable=False),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("registration_id", sa.String(length=64), nullable=True),
        sa.Column("registration_type", sa.String(length=16), nullable=True),
        sa.Column("details", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_admin_audit_logs_admin_username",
        "admin_audit_logs",
        ["admin_username"],
        unique=False,
    )
    op.create_index(
        "ix_admin_audit_logs_action",
        "admin_audit_logs",
        ["action"],
        unique=False,
    )
    op.create_index(
        "ix_admin_audit_logs_registration_id",
        "admin_audit_logs",
        ["registration_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_table("admin_audit_logs")
    op.drop_table("revoked_employee_tokens")
    op.drop_table("google_sheets_sync_records")
    op.drop_table("seller_registrations")
    op.drop_table("buyer_registrations")
