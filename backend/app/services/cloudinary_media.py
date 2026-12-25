import io

from app.core.config import Settings


def cloudinary_configured(settings: Settings) -> bool:
    values = (
        settings.cloudinary_cloud_name,
        settings.cloudinary_api_key,
        settings.cloudinary_api_secret,
    )
    if any(values) and not all(values):
        raise ValueError("Cloudinary configuration is incomplete.")
    return all(values)


def upload_campaign_image(content: bytes, filename: str, settings: Settings) -> str:
    import cloudinary.uploader

    result = cloudinary.uploader.upload(
        io.BytesIO(content),
        filename=filename,
        public_id=f"loyalfrost/campaigns/{filename.rsplit('.', 1)[0]}",
        resource_type="image",
        cloud_name=settings.cloudinary_cloud_name,
        api_key=settings.cloudinary_api_key,
        api_secret=settings.cloudinary_api_secret,
        secure=True,
        timeout=30,
    )
    return result["secure_url"]
