import { isMissingFeedbackTable, pageUrlForFeedback, parseFeedbackBody } from '@/lib/feedback';

describe('feedback', () => {
  it('requires a note and keeps an optional rating', () => {
    expect(parseFeedbackBody({ message: '   ' }).ok).toBe(false);
    const parsed = parseFeedbackBody({
      message: ' The save button did nothing ',
      rating: 4,
      pageUrl: 'https://www.wherenextai.com/plan-trip',
      screenWidth: 390.2,
      screenHeight: 844,
    });
    expect(parsed).toEqual({
      ok: true,
      value: {
        message: 'The save button did nothing',
        rating: 4,
        pageUrl: 'https://www.wherenextai.com/plan-trip',
        screenWidth: 390,
        screenHeight: 844,
      },
    });
  });

  it('drops sign-in tokens from the page address', () => {
    expect(
      pageUrlForFeedback('https://www.wherenextai.com/auth/callback?code=secret&next=%2Fplan-trip')
    ).toBe('https://www.wherenextai.com/auth/callback?next=%2Fplan-trip');
  });

  it('rejects a rating outside 1 to 5', () => {
    expect(parseFeedbackBody({ message: 'ok', rating: 6 }).ok).toBe(false);
  });

  it('only treats a missing feedback table as pending setup', () => {
    expect(isMissingFeedbackTable({ code: 'PGRST205', message: "Could not find the table 'public.feedback'" })).toBe(true);
    expect(isMissingFeedbackTable({ code: 'PGRST204', message: "Could not find the 'updated_at' column" })).toBe(false);
  });
});
