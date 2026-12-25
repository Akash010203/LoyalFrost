from unittest.mock import patch

import pytest

from app.core.config import Settings
from app.services.cloudinary_media import cloudinary_configured, upload_campaign_image


def test_cloudinary_configuration():
    assert not cloudinary_configured(Settings(_env_file=None, cloudinary_cloud_name="", cloudinary_api_key="", cloudinary_api_secret=""))
    with pytest.raises(ValueError):
        cloudinary_configured(Settings(_env_file=None, cloudinary_cloud_name="example", cloudinary_api_key="", cloudinary_api_secret=""))


def test_upload_returns_cloudinary_url():
    settings = Settings(_env_file=None, cloudinary_cloud_name="example", cloudinary_api_key="123", cloudinary_api_secret="test")
    with patch("cloudinary.uploader.upload", return_value={"secure_url": "https://example.com/image.png"}) as upload:
        assert upload_campaign_image(b"image", "store-id.png", settings) == "https://example.com/image.png"
    assert upload.call_args.kwargs["public_id"] == "loyalfrost/campaigns/store-id"
    assert upload.call_args.kwargs["filename"] == "store-id.png"
