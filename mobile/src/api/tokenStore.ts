import * as Keychain from 'react-native-keychain';

/** accessToken 보관. 로그아웃은 지우면 끝. */
export type TokenStore = {
  get: () => Promise<string | null>;
  set: (token: string) => Promise<void>;
  clear: () => Promise<void>;
};

const SERVICE = 'diary-exchange.token';

export const keychainTokenStore: TokenStore = {
  async get() {
    const r = await Keychain.getGenericPassword({ service: SERVICE });
    return r ? r.password : null;
  },
  async set(token) {
    await Keychain.setGenericPassword('token', token, { service: SERVICE });
  },
  async clear() {
    await Keychain.resetGenericPassword({ service: SERVICE });
  },
};

export function memoryTokenStore(initial: string | null = null): TokenStore {
  let token = initial;
  return {
    get: async () => token,
    set: async t => {
      token = t;
    },
    clear: async () => {
      token = null;
    },
  };
}
