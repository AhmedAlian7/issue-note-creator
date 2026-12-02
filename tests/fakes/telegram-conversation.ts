import type { Keyboard } from "@/server/telegram/api";
import { handleUpdate } from "@/server/telegram/handler";
import { updateInput, projectUpdate } from "@/server/telegram/update";
import { db } from "@/server/db";
import { FakeTelegramApi } from "./telegram";

export function conversation(chatId: number) {
  let nextUpdateId = chatId * 10_000;
  const api = new FakeTelegramApi();
  const message = {
    chat: { id: chatId, type: "private" },
    from: { id: chatId },
  };
  const textUpdate = (text: string) => ({
    update_id: nextUpdateId++,
    message: { ...message, text, message_id: nextUpdateId },
  });
  function dispatch(input: unknown) {
    const update = projectUpdate(updateInput.parse(input));
    if (!update) throw new Error("Simulator produced an invalid update");
    return handleUpdate(update, api);
  }
  const buttonUpdate = (
    data: string,
    messageId = api.photos.findLast(({ keyboard }) =>
      keyboard?.flat().some(({ callback_data }) => callback_data === data),
    )?.id ??
      Math.max(
        1,
        api.messages.findLastIndex(({ keyboard }) =>
          keyboard?.some((row) =>
            row.some(({ callback_data }) => callback_data === data),
          ),
        ) + 1,
      ),
  ) => ({
    update_id: nextUpdateId++,
    callback_query: {
      id: String(nextUpdateId),
      data,
      from: message.from,
      message: { ...message, message_id: messageId },
    },
  });
  const press = (data: string) => dispatch(buttonUpdate(data));
  const button = (label: string, keyboard?: Keyboard) => {
    const options =
      (
        keyboard ??
        api.photos.findLast((photo) => photo.keyboard)?.keyboard ??
        api.messages.at(-1)?.keyboard
      )?.flat() ?? [];
    const exact = options.find((item) => item.text === label);
    const choice = exact ?? options.find((item) => item.text.includes(label));
    if (!choice) throw new Error(`No button for ${label}`);
    return choice.callback_data;
  };
  return {
    api,
    textUpdate,
    buttonUpdate,
    dispatch,
    button,
    press,
    send: (text: string) => dispatch(textUpdate(text)),
    edit: (original: ReturnType<typeof textUpdate>, text: string) =>
      dispatch({
        update_id: nextUpdateId++,
        edited_message: { ...original.message, text },
      }),
    session: () => db.telegramSession.findUniqueOrThrow({ where: { chatId } }),
  };
}
