/** @type {import('eslint').Linter.Config} */
module.exports = {
  extends: ['./base.js', 'plugin:@next/next/recommended', 'prettier'],
  rules: {
    '@next/next/no-html-link-for-pages': 'off',
  },
};
