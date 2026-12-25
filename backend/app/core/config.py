from functools import lru_cache
from typing import List, Set
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    app_name: str = "LoyalFrost Multi-Tenant Loyalty API"
    frontend_origin: str = "http://localhost:3000"
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    supabase_url: str = "https://placeholder.supabase.co"
    supabase_service_role_key: str = "placeholder-service-role-key"
    supabase_jwt_secret: str = "placeholder-supabase-jwt-secret"

    clerk_jwks_url: str = ""
    clerk_issuer: str = ""
    clerk_secret_key: str = ""
    super_admin_emails: str = "akashupadhyay0303@gmail.com,akashupadhyay010203@gmail.com"

    cashier_jwt_secret: str = "dev-cashier-secret-change-in-prod"
    cron_secret: str = "dev-cron-secret-change-in-prod"

    meta_webhook_verify_token: str = "loyalfrost_verify_token_2026"
    meta_graph_api_version: str = "v21.0"

    llm_api_key: str = ""
    llm_api_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"

    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""

    enable_internal_scheduler: bool = True

    @property
    def cors_origins(self) -> List[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if self.frontend_origin and self.frontend_origin not in origins:
            origins.append(self.frontend_origin)
        return origins

    @property
    def effective_clerk_jwks_url(self) -> str:
        if self.clerk_jwks_url.strip():
            return self.clerk_jwks_url.strip()
        if self.clerk_issuer.strip():
            return f"{self.clerk_issuer.strip().rstrip('/')}/.well-known/jwks.json"
        return ""

    @property
    def super_admin_email_set(self) -> Set[str]:
        return {
            e.strip().lower()
            for e in self.super_admin_emails.split(",")
            if e.strip()
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()
