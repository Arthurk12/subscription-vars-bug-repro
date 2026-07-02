// Same subscription/variable shape as GET_CAPTIONS_SINCE in the main plugin
// (src/components/queries.ts) — the "locale" variable is what gets swapped
// rapidly by the selector to try to reproduce the bug.
export const GET_CAPTIONS_SINCE = `
subscription getCaptionsSince($locale: String!, $since: timestamptz!) {
  caption_history(
    where: { locale: { _eq: $locale }, createdAt: { _gt: $since } }
    order_by: { createdAt: desc }
  ) {
    captionId
    captionText
    locale
    createdAt
    user {
      name
    }
  }
}
`;
