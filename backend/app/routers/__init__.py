from app.routers.admin import router as admin_router
from app.routers.employee import router as employee_router
from app.routers.health import router as health_router
from app.routers.registrations import router as registrations_router

__all__ = [
    "registrations_router",
    "employee_router",
    "admin_router",
    "health_router",
]
