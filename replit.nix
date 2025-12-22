{ pkgs }: {
  deps = [
    pkgs.nodejs-18_x
    pkgs.chromium
    pkgs.libuuid
  ];
  env = {
    PLAYWRIGHT_BROWSERS_PATH = "${pkgs.chromium}/bin";
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
  };
}
