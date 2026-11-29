// Linear-space bounded comparison: preserve exact text, highlight the changed span.
// This is a contiguous-span diff, not a claim of a minimal word-by-word edit script.
export function compareText(original:string,revised:string){
 let prefix=0;while(prefix<original.length&&prefix<revised.length&&original[prefix]===revised[prefix])prefix++;
 // Do not split a UTF-16 surrogate pair.
 if(prefix>0&&/[\uD800-\uDBFF]/.test(original[prefix-1]))prefix--;
 let suffix=0;while(suffix<original.length-prefix&&suffix<revised.length-prefix&&original[original.length-1-suffix]===revised[revised.length-1-suffix])suffix++;
 if(suffix>0&&/[\uDC00-\uDFFF]/.test(original[original.length-suffix]))suffix--;
 return {prefix:original.slice(0,prefix),removed:original.slice(prefix,original.length-suffix),added:revised.slice(prefix,revised.length-suffix),suffix:suffix?original.slice(-suffix):''};
}

