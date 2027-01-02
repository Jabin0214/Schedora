import { message } from 'antd';

/** For a form that closes without saving, so that nobody takes it for saved. */
export const sayNoChanges = () => void message.info('No changes');
