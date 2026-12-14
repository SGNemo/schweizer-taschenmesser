/** Where bug reports go. Both are only opened in the browser / mail app on a click; the app sends nothing. */
export const REPORT_REPO_URL = 'https://github.com/SGNemo/schweizer-taschenmesser';
/** The maintainer's address for reports and feedback (set 2026-12-14). A `.invalid` address hides the mail button. */
export const REPORT_MAIL = 'sven.nemo0@gmail.com';
export const hasReportMail = (): boolean => !REPORT_MAIL.endsWith('.invalid');
