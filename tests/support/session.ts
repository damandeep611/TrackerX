/** Who the next Server Action call comes from (read by the mocks in setup.ts). */
export const session: { userId: string | null; timeZone: string | null } = { userId: null, timeZone: null };

export const signIn = (userId: string) => {
  session.userId = userId;
};

export const signOut = () => {
  session.userId = null;
};
