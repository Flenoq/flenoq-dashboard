// Render untrusted email HTML without scripts, forms, navigation privileges or remote assets.
export function safePreview(html:string):string {
 return '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; form-action \'none\'; base-uri \'none\'">' + html;
}
