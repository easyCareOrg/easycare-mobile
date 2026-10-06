module.exports = function (api) {
    api.cache(true);
    return {
      presets: [
        ["babel-preset-expo", { jsxImportSource: "nativewind" }],
        "nativewind/babel",
      ],
      plugins: [
        ["@babel/plugin-transform-typescript", { allowDeclareFields: true, isTSX: true, allExtensions: true }],
        ["@babel/plugin-proposal-decorators", { "legacy": true }]
      ]
    };
  };