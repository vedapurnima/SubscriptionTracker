from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import (
    LoginRequest,
    PasswordResetRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
    authenticate_user,
    create_access_token,
    get_current_user,
    register_user,
    reset_password,
)

router = APIRouter(prefix='/api/auth', tags=['authentication'])


@router.post('/register', status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest) -> dict:
    return register_user(payload)


@router.post('/login')
def login(payload: LoginRequest) -> TokenResponse:
    user = authenticate_user(payload)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail='Invalid email or password.',
            headers={'WWW-Authenticate': 'Bearer'},
        )
    token = create_access_token(str(user['user_id']))
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            user_id=str(user['user_id']),
            name=str(user['name']),
            email=str(user['email']),
            created_at=str(user.get('created_at', '')),
        ),
    )


@router.post('/password/reset')
def password_reset(payload: PasswordResetRequest) -> dict:
    return reset_password(payload)


@router.get('/me')
def me(current_user: dict = Depends(get_current_user)) -> dict:
    return {
        key: value
        for key, value in current_user.items()
        if key != 'password_hash'
    }
