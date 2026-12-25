import logging
import os
from typing import Any
import requests
from django.utils import timezone

from apps.batches.models import Batch
from apps.notifications.models import WhatsAppLog

logger = logging.getLogger(__name__)
GRAPH_API_BASE = "https://graph.facebook.com/v21.0"


def build_batch_bill_payload(batch: Batch) -> dict[str, Any]:
    """Builds the combined Marga + Margee bill summary using BEFORE-cutting weights."""
    bill = batch.bill
    items_by_type = {it.hen_type: it for it in batch.items.all()}
    marga = items_by_type.get("MARGA")
    margee = items_by_type.get("MARGEE")

    marga_line = (
        f"Marga: {marga.hen_count} hens × {marga.before_cutting_weight_kg} kg × ₹{marga.selling_rate_per_kg}/kg = ₹{marga.line_amount}"
        if marga
        else "Marga: None"
    )
    margee_line = (
        f"Margee: {margee.hen_count} hens × {margee.before_cutting_weight_kg} kg × ₹{margee.selling_rate_per_kg}/kg = ₹{margee.line_amount}"
        if margee
        else "Margee: None"
    )

    return {
        "customer_name": batch.customer.name,
        "batch_code": batch.batch_code,
        "batch_date": str(batch.batch_date),
        "marga_summary": marga_line,
        "margee_summary": margee_line,
        "combined_total": f"₹{bill.net_payable}",
        "photo_count": batch.photos.count(),
    }


def _upload_photo_to_meta(phone_number_id: str, access_token: str, photo_path: str, mime_type: str) -> str:
    url = f"{GRAPH_API_BASE}/{phone_number_id}/media"
    headers = {"Authorization": f"Bearer {access_token}"}
    with open(photo_path, "rb") as f:
        files = {"file": (os.path.basename(photo_path), f, mime_type or "image/jpeg")}
        data = {"messaging_product": "whatsapp"}
        resp = requests.post(url, headers=headers, data=data, files=files, timeout=20)
    resp.raise_for_status()
    return resp.json()["id"]


def dispatch_whatsapp_for_batch(batch: Batch, log_obj: WhatsAppLog | None = None) -> WhatsAppLog:
    """
    Sends one combined WhatsApp Business Cloud API message with actual batch photos.
    Stores status, Meta message ID, sent_at, and any error for safe retry.
    """
    template_name = os.environ.get("WHATSAPP_TEMPLATE_NAME", "hen_batch_bill_combined")
    phone_number_id = os.environ.get("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    access_token = os.environ.get("WHATSAPP_ACCESS_TOKEN", "").strip()

    payload_summary = build_batch_bill_payload(batch)
    recipient = batch.customer.whatsapp_number.lstrip("+")

    if log_obj is None:
        log_obj = WhatsAppLog.objects.create(
            batch=batch,
            customer=batch.customer,
            recipient_phone=batch.customer.whatsapp_number,
            template_name=template_name,
            payload_json=payload_summary,
            status=WhatsAppLog.Status.QUEUED,
        )
    else:
        log_obj.retry_count += 1
        log_obj.status = WhatsAppLog.Status.QUEUED
        log_obj.error_code = None
        log_obj.error_message = None
        log_obj.save(update_fields=["retry_count", "status", "error_code", "error_message", "updated_at"])

    if not phone_number_id or not access_token:
        log_obj.status = WhatsAppLog.Status.FAILED
        log_obj.error_code = "WHATSAPP_NOT_CONFIGURED"
        log_obj.error_message = "WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN is missing in .env."
        log_obj.save(update_fields=["status", "error_code", "error_message", "updated_at"])
        return log_obj

    try:
        # Upload actual batch photos (before & after cutting; never stock photos)
        media_ids = []
        for photo in batch.photos.all():
            if photo.image and os.path.exists(photo.image.path):
                mid = _upload_photo_to_meta(
                    phone_number_id, access_token, photo.image.path, photo.mime_type or "image/jpeg"
                )
                media_ids.append(mid)

        log_obj.media_ids_json = media_ids

        # Send official approved template message with first actual batch photo in header (if present)
        components = []
        if media_ids:
            components.append(
                {
                    "type": "header",
                    "parameters": [{"type": "image", "image": {"id": media_ids[0]}}],
                }
            )
        components.append(
            {
                "type": "body",
                "parameters": [
                    {"type": "text", "text": payload_summary["customer_name"]},
                    {"type": "text", "text": payload_summary["batch_code"]},
                    {"type": "text", "text": payload_summary["marga_summary"]},
                    {"type": "text", "text": payload_summary["margee_summary"]},
                    {"type": "text", "text": payload_summary["combined_total"]},
                ],
            }
        )

        msg_url = f"{GRAPH_API_BASE}/{phone_number_id}/messages"
        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }
        body = {
            "messaging_product": "whatsapp",
            "to": recipient,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": "en"},
                "components": components,
            },
        }
        resp = requests.post(msg_url, headers=headers, json=body, timeout=20)
        resp.raise_for_status()
        resp_data = resp.json()
        messages = resp_data.get("messages") or []
        log_obj.meta_message_id = messages[0]["id"] if messages else None
        log_obj.status = WhatsAppLog.Status.SENT
        log_obj.sent_at = timezone.now()

        # Attempt to send remaining actual batch photos (succeeds if 24h customer service window is open)
        extra_warnings = []
        for extra_mid in media_ids[1:]:
            try:
                extra_body = {
                    "messaging_product": "whatsapp",
                    "to": recipient,
                    "type": "image",
                    "image": {"id": extra_mid},
                }
                extra_resp = requests.post(msg_url, headers=headers, json=extra_body, timeout=15)
                if not extra_resp.ok:
                    extra_warnings.append(f"Extra photo {extra_mid}: HTTP {extra_resp.status_code}")
            except Exception as extra_exc:
                extra_warnings.append(f"Extra photo {extra_mid}: {extra_exc}")

        if extra_warnings:
            log_obj.error_message = "; ".join(extra_warnings)[:1000]

        log_obj.save(update_fields=["media_ids_json", "meta_message_id", "status", "sent_at", "error_message", "updated_at"])

        # Mark batch COMPLETED once WhatsApp dispatch succeeds
        if batch.status == Batch.Status.SUBMITTED:
            batch.status = Batch.Status.COMPLETED
            batch.save(update_fields=["status", "updated_at"])

    except Exception as exc:
        logger.exception("WhatsApp dispatch failed for batch %s", batch.batch_code)
        log_obj.status = WhatsAppLog.Status.FAILED
        log_obj.error_code = "META_API_ERROR"
        log_obj.error_message = str(exc)[:1000]
        log_obj.save(update_fields=["media_ids_json", "status", "error_code", "error_message", "updated_at"])

    return log_obj
