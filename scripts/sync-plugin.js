const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const targetDir = process.env.DLSS_MFG_PLUGIN_DIR
    ? path.resolve(process.env.DLSS_MFG_PLUGIN_DIR)
    : path.join('X:', 'Games', 'Steam', 'millennium', 'plugins', 'dlss-mfg-manager');

function copyFile(src, dst) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
}

function syncDir(srcDir, dstDir) {
    fs.mkdirSync(dstDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        const srcPath = path.join(srcDir, entry.name);
        const dstPath = path.join(dstDir, entry.name);
        if (entry.isDirectory()) {
            syncDir(srcPath, dstPath);
        } else if (entry.isFile()) {
            copyFile(srcPath, dstPath);
        }
    }
}

copyFile(path.join(repoRoot, 'plugin.json'), path.join(targetDir, 'plugin.json'));
copyFile(
    path.join(repoRoot, '.millennium', 'Dist', 'index.js'),
    path.join(targetDir, '.millennium', 'Dist', 'index.js'),
);
syncDir(path.join(repoRoot, 'backend'), path.join(targetDir, 'backend'));

console.log('Synced plugin.json, backend/, and .millennium/Dist/index.js ->', targetDir);
