import { Alert } from 'react-native';
import { askChoice, onDialog } from '../dialog';

const buttons = [
  { text: 'ביטול', style: 'cancel' as const },
  { text: 'מחק', style: 'destructive' as const },
];

test('in the app it uses the native alert and resolves with the tapped button', async () => {
  const spy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, btns) => { btns?.[1].onPress?.(); });
  await expect(askChoice('מחיקה', 'בטוח?', buttons, 'android')).resolves.toBe(1);
  expect(spy).toHaveBeenCalledWith('מחיקה', 'בטוח?', expect.any(Array), { cancelable: true, onDismiss: expect.any(Function) });
  spy.mockRestore();
});

test('on web, where the native alert does nothing, it asks the in-app dialog', async () => {
  const off = onDialog((req) => req.resolve(1));
  await expect(askChoice('מחיקה', 'בטוח?', buttons, 'web')).resolves.toBe(1);
  off();
});

test('on web with no dialog on screen it resolves null instead of hanging', async () => {
  await expect(askChoice('מחיקה', 'בטוח?', buttons, 'web')).resolves.toBeNull();
});

test('in the app, more than three buttons go to the in-app dialog (Android alerts show at most three)', async () => {
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const off = onDialog((req) => req.resolve(3));
  const four = [{ text: 'א' }, { text: 'ב' }, { text: 'ג' }, { text: 'ביטול', style: 'cancel' as const }];
  await expect(askChoice('דיווח', 'מה הבעיה?', four, 'android')).resolves.toBe(3);
  expect(spy).not.toHaveBeenCalled();
  off();
  spy.mockRestore();
});
