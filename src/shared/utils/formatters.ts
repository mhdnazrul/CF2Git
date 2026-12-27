import { getExtension } from "./languageMap";

export const sanitizeFilename = (name: string): string => {
  return name
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "_");
};

export const isSafeSubdirectory = (name: string): boolean => {
  const normalized = name.replace(/^\/+|\/+$/g, "");
  return (
    !name.includes("\\") &&
    (!normalized ||
      normalized
        .split("/")
        .every((segment) => segment !== "" && segment !== "." && segment !== ".."))
  );
};

export const generateFilePath = (
  problemId: string,
  problemName: string,
  language: string,
  useSubdirectory: boolean,
  subdirectoryName: string,
): string => {
  const sanitizedName = sanitizeFilename(problemName);
  const ext = getExtension(language);

  const filename = `${problemId}_${sanitizedName}${ext}`;

  if (useSubdirectory && subdirectoryName) {
    if (!isSafeSubdirectory(subdirectoryName)) {
      throw new Error("Subdirectory cannot contain '.' or '..' path segments or backslashes.");
    }
    const subDir = subdirectoryName.replace(/^\/+|\/+$/g, "");
    if (subDir) return `${subDir}/${filename}`;
  }

  return filename;
};
