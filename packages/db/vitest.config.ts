import { mergeConfig } from 'vitest/config';
import nodeConfig from '@repo/config-vitest/vitest.node';

export default mergeConfig(nodeConfig, {});
