// The rating prompt's native half doesn't exist under Jest. The real package also notes the day the app was first opened
// under a storage key of its own, in the iOS and Android apps alone: a store test that counts keys is about the web, where
// it writes nothing. Each prompt's goodMoment is a mock, so a test can count what was reported.
export const createReviewPrompt = () => ({ goodMoment: jest.fn(() => Promise.resolve(false)) })
