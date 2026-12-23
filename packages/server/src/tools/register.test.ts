import { describe, expect, it } from 'vitest';

import { MpgError, MpgTransportError } from '../mpg/errors.ts';
import { errors } from './register.ts';

describe('tool error kinds', () => {
  it('labels an mPG status, a transport failure and anything else', () => {
    expect(errors.kind(new MpgError(500, 'x', 'boom'))).toBe('500');
    expect(errors.kind(new MpgTransportError('unreachable'))).toBe('transport');
    expect(errors.kind(new Error('bug'))).toBe('internal');
  });

  it('reports only mPG errors to the model', () => {
    expect(errors.isReportable(new MpgError(500, 'x', 'boom'))).toBe(true);
    expect(errors.isReportable(new MpgTransportError('unreachable'))).toBe(true);
    expect(errors.isReportable(new Error('bug'))).toBe(false);
  });
});
