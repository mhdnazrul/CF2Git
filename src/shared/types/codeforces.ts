export interface CfProblem {
  index: string;
  name: string;
}

export interface Submission {
  id: number;
  contestId?: number;
  creationTimeSeconds?: number;
  verdict: string;
  programmingLanguage: string;
  problem: CfProblem;
}
