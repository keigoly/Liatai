// src/components/common/XNotice.tsx
// X を表示できない時の案内（鍵が無い・許可が無い・取れなかった理由）と、そこから取れる行動

import type { XAccess } from '../../hooks/useXAccess';
import type { TranslationKey } from '../../i18n/translations';
import type { XFailure, XFailureKind } from '../../types/index';
import { X_API } from '../../constants/index';
import { formatClock } from '../../utils/xApi';
import { Notice, NoticeButton, NoticeLink } from './Notice';

interface XNoticeProps {
  t: (key: TranslationKey) => string;
  access: XAccess;
  failure: XFailure | null;
  /** 同じ内容を X のサイトで見る時の URL。鍵が無くても使える。 */
  openUrl: string;
  onRetry: () => void;
  onOpenSettings: () => void;
}

const MESSAGE_KEYS: Record<XFailureKind, TranslationKey> = {
  unauthorized: 'xErrorUnauthorized',
  credits: 'xErrorCredits',
  capped: 'xErrorCapped',
  forbidden: 'xErrorForbidden',
  rateLimit: 'xErrorRateLimit',
  badRequest: 'xErrorBadRequest',
  server: 'xErrorServer',
  network: 'loadFailed',
};

const failureText = (t: XNoticeProps['t'], failure: XFailure): string => {
  if (failure.kind !== 'rateLimit' || !failure.retryAt) return t(MESSAGE_KEYS[failure.kind]);
  return t('xErrorRateLimitUntil').replace('{time}', formatClock(failure.retryAt));
};

export const XNotice = ({ t, access, failure, openUrl, onRetry, onOpenSettings }: XNoticeProps) => {
  const openOnX = <NoticeLink href={openUrl}>{t('openOnX')}</NoticeLink>;

  if (access.missing === 'key') {
    return (
      <Notice actions={<><NoticeButton onClick={onOpenSettings}>{t('openSettings')}</NoticeButton>{openOnX}</>}>
        {t('xKeyNeeded')}
      </Notice>
    );
  }
  if (access.missing === 'permission') {
    return (
      <Notice actions={<><NoticeButton onClick={() => void access.allow()}>{t('suggestPermissionAllow')}</NoticeButton>{openOnX}</>}>
        {t('xPermissionNeeded')}
      </Notice>
    );
  }
  if (!failure) return null;

  const needsSettings = failure.kind === 'unauthorized';
  const needsConsole = failure.kind === 'credits' || failure.kind === 'capped' || failure.kind === 'forbidden';
  return (
    <Notice
      actions={
        <>
          {failure.kind !== 'badRequest' && <NoticeButton onClick={onRetry}>{t('retry')}</NoticeButton>}
          {needsSettings && <NoticeButton onClick={onOpenSettings}>{t('openSettings')}</NoticeButton>}
          {needsConsole && <NoticeLink href={X_API.CONSOLE_URL}>{t('xConsole')}</NoticeLink>}
          {openOnX}
        </>
      }
    >
      {failureText(t, failure)}
      {failure.detail && <span className="block mt-2 text-xs text-gray-500 break-words">{failure.detail}</span>}
    </Notice>
  );
};
