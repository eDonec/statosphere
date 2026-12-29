export const paths = () => [{ params: { name: "Button" } }, { params: { name: "button" } }];

export default ({ params }: { params: { name: string } }) => JSON.stringify(params);
