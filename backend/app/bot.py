"""Telegram bot launcher for NEXUS.

Run from backend directory:
    python -m app.bot

Keep BOT_TOKEN private. The Mini App URL must be HTTPS and publicly reachable.
"""
import logging
from telegram import (
    Update, InlineKeyboardButton, InlineKeyboardMarkup,
    MenuButtonWebApp, WebAppInfo,
)
from telegram.ext import Application, CommandHandler, ContextTypes
from .config import settings

logging.basicConfig(
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    level=logging.INFO,
)
log = logging.getLogger(__name__)

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [[InlineKeyboardButton(
        "🛍 Открыть NEXUS",
        web_app=WebAppInfo(url=settings.webapp_url),
    )]]
    await update.effective_message.reply_text(
        "Добро пожаловать в NEXUS!\n"
        "Цифровые товары, игровые товары и услуги — в одном месте.",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )

async def post_init(app: Application):
    # Adds a persistent "Open shop" button to the bot chat menu.
    await app.bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(
            text="Открыть магазин",
            web_app=WebAppInfo(url=settings.webapp_url),
        )
    )
    log.info("Bot menu button configured for %s", settings.webapp_url)

def main():
    if not settings.bot_token or settings.bot_token == "replace_me":
        raise RuntimeError("Set BOT_TOKEN in backend/.env before starting the bot.")
    if not settings.webapp_url.startswith("https://"):
        raise RuntimeError("WEBAPP_URL must be a public HTTPS URL.")
    app = Application.builder().token(settings.bot_token).post_init(post_init).build()
    app.add_handler(CommandHandler("start", start))
    log.info("Starting NEXUS bot")
    app.run_polling(allowed_updates=Update.ALL_TYPES)

if __name__ == "__main__":
    main()
