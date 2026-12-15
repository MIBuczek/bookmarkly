const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
const aliases = {
  '@bookmarkly/shared/types': path.resolve(workspaceRoot, 'libs/shared/types/src'),
  '@bookmarkly/shared/utils': path.resolve(workspaceRoot, 'libs/shared/utils/src'),
  '@bookmarkly/data-access': path.resolve(workspaceRoot, 'libs/data-access/src'),
  '@bookmarkly/ui': path.resolve(workspaceRoot, 'libs/ui/src'),
  '@bookmarkly/features/auth': path.resolve(workspaceRoot, 'libs/features/auth/src'),
  '@bookmarkly/features/links': path.resolve(workspaceRoot, 'libs/features/links/src'),
  '@assets': path.resolve(projectRoot, 'assets'),
  '@': projectRoot,
};

// Nested Nx libraries are not npm workspaces, so mirror the TS path aliases for Metro.
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const match = Object.entries(aliases).find(([alias]) => moduleName === alias || moduleName.startsWith(`${alias}/`));

  if (match) {
    const [alias, target] = match;
    return context.resolveRequest(context, path.join(target, moduleName.slice(alias.length)), platform);
  }

  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = withNativeWind(config, {
  input: './global.css',
  inlineRem: false,
});
