# Optional AI FAQ assistant

The AI module is disabled by default. Configure `OPENAI_API_KEY` and `OPENAI_MODEL` in the bot environment, then enable the AI module with `/modules enable ai`. A server administrator sets approved knowledge using `/ai knowledge-set`, then enables the FAQ assistant with `/ai enable`.

Members ask questions with `/ai ask`. The assistant is limited to the administrator-approved FAQ/rules text and must say when the answer is not covered.

## Privacy and cost controls

- No private tickets, message history, deleted content, member profiles or moderation records are sent to the provider.
- Only the saved administrator-approved knowledge and the member's explicit question are sent.
- The command replies ephemerally.
- Limits: 20 requests per server per UTC day and 5 per member per UTC day.
- Knowledge is limited to 5,000 characters; questions to 500 characters; output to 350 tokens.
- The feature is opt-in per guild and disabled by default. Disable with `/ai disable`.
- API keys are environment secrets and are never stored in SQLite or exported configuration.
- AI answers can be inaccurate; members should contact staff for definitive server policy decisions.
