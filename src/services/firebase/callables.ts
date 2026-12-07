/** Typed `httpsCallable` wrapper for the CityPass functions (region asia-southeast1). */
import { httpsCallable } from 'firebase/functions';

import type { CallableContract, CallableName } from './dto';
import { getCallableFunctions } from './sdk';

export type CallFn = <N extends CallableName>(
  name: N,
  ...data: CallableContract[N]['req'] extends void ? [] : [CallableContract[N]['req']]
) => Promise<CallableContract[N]['res']>;

export const callFunction: CallFn = async (name, ...data) => {
  const fn = httpsCallable<unknown, CallableContract[typeof name]['res']>(getCallableFunctions(), name);
  const result = await fn(data[0]);
  return result.data;
};
