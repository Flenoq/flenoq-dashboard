import {expect,test} from "bun:test";
import {safePreview} from "./safe-preview";
test("restricts resources before the untrusted email markup",()=>{
 const html='<img src="https://example.com/tracker"><script>alert(1)</script>';
 const doc=safePreview(html);
 expect(doc.startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
 expect(doc).toContain("default-src 'none'");
 expect(doc.endsWith(html)).toBe(true);
});
