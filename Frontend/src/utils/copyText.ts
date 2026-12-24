import { message } from 'antd';

/** Copies text and reports success only after the clipboard accepted it. */
export async function copyText(text: string, successMessage = 'Copied'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    message.success(successMessage);
  } catch {
    message.error('Copy failed');
  }
}
