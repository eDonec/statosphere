export const paths = () => [{ params: { name: "button" } }, { params: { name: "button-2" } }];

export default ({ params }: { params: { name: string } }) => JSON.stringify(params);
