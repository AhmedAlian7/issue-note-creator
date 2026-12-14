export function formatItemText(
  mainName: string,
  pieceName: string | null,
  recipientName: string | null,
) {
  const item = pieceName ? mainName + " – " + pieceName : mainName;
  return recipientName ? item + " –\n" + recipientName : item;
}
