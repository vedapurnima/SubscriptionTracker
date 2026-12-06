import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

backend_dir = Path(__file__).resolve().parents[2]
load_dotenv(backend_dir.parent / '.env')
load_dotenv(backend_dir / '.env')


def _is_placeholder(value: str) -> bool:
    return value.upper().startswith('REPLACE_WITH_')


@dataclass(frozen=True)
class Settings:
    cors_origins: list[str]
    sheets_spreadsheet_id: str
    service_account_file: str
    service_account_json: str
    jwt_secret_key: str = ''
    jwt_algorithm: str = 'HS256'
    jwt_access_token_expire_minutes: int = 60

    @classmethod
    def from_environment(cls) -> 'Settings':
        return cls(
            cors_origins=[
                origin.strip().rstrip('/')
                for origin in os.getenv(
                    'CORS_ORIGINS',
                    'http://localhost:5173,http://127.0.0.1:5173',
                ).split(',')
                if origin.strip()
            ],
            sheets_spreadsheet_id=os.getenv('GOOGLE_SHEETS_SPREADSHEET_ID', '').strip(),
            service_account_file=os.getenv('GOOGLE_SERVICE_ACCOUNT_FILE', '').strip(),
            service_account_json=os.getenv('GOOGLE_SERVICE_ACCOUNT_JSON', '').strip(),
            jwt_secret_key=os.getenv('JWT_SECRET_KEY', '').strip(),
            jwt_algorithm=os.getenv('JWT_ALGORITHM', 'HS256').strip(),
            jwt_access_token_expire_minutes=int(os.getenv('JWT_ACCESS_TOKEN_EXPIRE_MINUTES', '60')),
        )

    def sheets_configuration_issues(self) -> list[str]:
        issues = []
        if not self.sheets_spreadsheet_id or _is_placeholder(self.sheets_spreadsheet_id):
            issues.append('GOOGLE_SHEETS_SPREADSHEET_ID')
        file_configured = bool(self.service_account_file and not _is_placeholder(self.service_account_file))
        json_configured = bool(self.service_account_json and not _is_placeholder(self.service_account_json))
        if not file_configured and not json_configured:
            issues.append('GOOGLE_SERVICE_ACCOUNT_FILE or GOOGLE_SERVICE_ACCOUNT_JSON')
        elif (
            file_configured
            and not json_configured
            and not Path(self.service_account_file).expanduser().is_file()
        ):
            issues.append('GOOGLE_SERVICE_ACCOUNT_FILE (file not found)')
        return issues

    def authentication_configuration_issues(self) -> list[str]:
        if not self.jwt_secret_key or _is_placeholder(self.jwt_secret_key):
            return ['JWT_SECRET_KEY']
        if len(self.jwt_secret_key) < 32:
            return ['JWT_SECRET_KEY (must be at least 32 characters)']
        return []


settings = Settings.from_environment()
