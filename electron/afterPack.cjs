/**
 * Хук electron-builder: вшивает иконку и сведения о программе в .exe.
 * Обычно это делает rcedit, но на Linux/macOS ему нужен wine; resedit — чистый JS.
 */
const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const { productFilename, info } = context.packager.appInfo;
  const exePath = path.join(context.appOutDir, `${productFilename}.exe`);
  const icoPath = path.join(__dirname, 'icon.ico');

  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath));
  const res = ResEdit.NtExecutableResource.from(exe);

  const icon = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const target = groups[0] ?? { id: 1, lang: 1033 };
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    target.id,
    target.lang,
    icon.icons.map((item) => item.data),
  );

  const version = info.metadata.version;
  const [major = 0, minor = 0, patch = 0] = version.split('.').map((n) => parseInt(n, 10) || 0);
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const lang = { lang: 1033, codepage: 1200 };
    vi.setFileVersion(major, minor, patch, 0, 1033);
    vi.setProductVersion(major, minor, patch, 0, 1033);
    vi.setStringValues(lang, {
      FileDescription: context.packager.appInfo.productName,
      ProductName: context.packager.appInfo.productName,
      CompanyName: 'EightTeens · NIS Aktau',
      LegalCopyright: 'EightTeens',
      OriginalFilename: `${productFilename}.exe`,
      InternalName: productFilename,
    });
    vi.outputToResourceEntries(res.entries);
  }

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
};
