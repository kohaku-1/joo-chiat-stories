// Cloud save backend. Progress always lives in this browser (localStorage);
// a backend only adds the optional "save under a username" feature.
//
// No backend is connected right now: Supabase was removed and Firebase is next.
// While `cloud` is null, the username save card stays hidden and nothing
// leaves the device. To connect one, export an object with:
//
//   load(username)       -> Promise<data | null>   (null = nothing saved yet)
//   save(username, data) -> Promise<void>
//
// where data is { stamps, badges, interested, vouchers, savedAt }.
// See ./README.md for a Firebase (Firestore) sketch.
export const cloud = null;
