export interface TelegramPublishResult {
  messageId: number;
  chatId: string;
}

export async function publishToTelegramChannel(params: {
  botToken: string;
  channelId: string;
  text: string;
  miniAppUrl?: string;
  buttonText?: string;
  editMessageId?: number | null;
}): Promise<TelegramPublishResult> {
  if (!params.botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN is required to publish to Telegram');
  }
  if (!params.channelId) {
    throw new Error('Channel ID / @username is required');
  }

  const method = params.editMessageId ? 'editMessageText' : 'sendMessage';
  const endpoint = `https://api.telegram.org/bot${params.botToken}/${method}`;

  const body: Record<string, unknown> = {
    chat_id: params.channelId,
    text: params.text,
    parse_mode: 'HTML',
  };

  if (params.editMessageId) {
    body.message_id = params.editMessageId;
  }

  if (params.miniAppUrl) {
    body.reply_markup = {
      inline_keyboard: [
        [
          {
            text: params.buttonText || 'Open Mini App',
            url: params.miniAppUrl,
          },
        ],
      ],
    };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });

  const data = (await res.json()) as {
    ok: boolean;
    description?: string;
    result?: { message_id: number };
  };

  if (!res.ok || !data.ok || !data.result) {
    throw new Error(data.description || `Telegram Bot API error (${res.status})`);
  }

  return {
    messageId: data.result.message_id,
    chatId: params.channelId,
  };
}
