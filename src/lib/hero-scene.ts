export function shouldRequestHeroScene(userChoice: boolean | null, preview: boolean, previewVisible: boolean): boolean {
  return userChoice ?? (!preview || previewVisible);
}
